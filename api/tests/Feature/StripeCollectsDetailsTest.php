<?php

use App\Enums\OrderStatus;
use App\Models\Concert;
use App\Models\ConcertTicketType;
use App\Models\Order;
use App\Models\ShopItem;
use App\Models\Ticket;
use App\Models\User;
use App\Services\StripeService;
use App\Support\ShippingCountries;
use Laravel\Passport\Passport;
use Stripe\Checkout\Session;

/**
 * A basket checkout sends only the items: Stripe asks the fan for their email,
 * name and (for merch) a shipping address in one of the band's countries, and
 * the webhook copies them onto the order.
 */
beforeEach(function () {
    $this->createProfile();

    $this->sessionParams = null;
    $stripe = Mockery::mock(StripeService::class);
    $stripe->shouldReceive('createCheckoutSession')->andReturnUsing(function (array $params) {
        $this->sessionParams = $params;

        return Session::constructFrom(['id' => 'cs_test_basket', 'url' => 'https://checkout.stripe.com/pay/cs_test_basket']);
    });
    $this->app->instance(StripeService::class, $stripe);
});

function basketItem(): ShopItem
{
    $item = ShopItem::factory()->create(['stock_quantity' => 5]);
    $item->prices()->create(['currency' => 'EUR', 'amount' => 25.00]);

    return $item;
}

describe('a basket checkout', function () {
    it('needs no customer and lets Stripe collect the address in the default countries', function () {
        $res = $this->postJson('/api/checkout', [
            'currency' => 'EUR',
            'items'    => [['shop_item_id' => basketItem()->id, 'quantity' => 1]],
        ])->assertSuccessful();

        expect($this->sessionParams['shipping_address_collection']['allowed_countries'])
            ->toBe(ShippingCountries::DEFAULT)
            ->and($this->sessionParams)->not->toHaveKey('customer_email');

        $order = Order::where('uuid', $res->json('order_uuid'))->firstOrFail();
        expect($order->email)->toBeNull()
            ->and($order->name)->toBeNull()
            ->and($order->shipping_address)->toBeNull();
    });

    it('offers the countries the band chose', function () {
        ShippingCountries::set(['pl', 'DE']);

        $this->postJson('/api/checkout', [
            'currency' => 'EUR',
            'items'    => [['shop_item_id' => basketItem()->id, 'quantity' => 1]],
        ])->assertSuccessful();

        expect($this->sessionParams['shipping_address_collection']['allowed_countries'])->toBe(['PL', 'DE']);
    });

    it('keeps an address the caller sent, and does not ask Stripe for one', function () {
        $this->postJson('/api/checkout', [
            'currency' => 'EUR',
            'items'    => [['shop_item_id' => basketItem()->id, 'quantity' => 1]],
            'customer' => [
                'name'  => 'Jane',
                'email' => 'jane@example.com',
                'shipping_address' => ['line1' => 'A 1', 'city' => 'Kraków', 'postal_code' => '30-001', 'country' => 'PL'],
            ],
        ])->assertSuccessful();

        expect($this->sessionParams)->not->toHaveKey('shipping_address_collection')
            ->and($this->sessionParams['customer_email'])->toBe('jane@example.com');
    });

    it('asks no address for tickets, and fills in the email the ticket form gave', function () {
        $type = ConcertTicketType::create(['concert_id' => Concert::factory()->create()->id, 'name' => 'GA']);
        $type->tiers()->create(['name' => 'Standard', 'price' => 20.00, 'currency' => 'EUR']);

        $this->postJson('/api/checkout', [
            'currency' => 'EUR',
            'items'    => [['ticket_type_id' => $type->id, 'quantity' => 1]],
            'customer' => ['name' => 'Fan', 'email' => 'fan@example.com'],
        ])->assertSuccessful();

        expect($this->sessionParams)->not->toHaveKey('shipping_address_collection')
            ->and($this->sessionParams['customer_email'])->toBe('fan@example.com');
    });

    it('still requires a name and an email for tickets', function () {
        $type = ConcertTicketType::create(['concert_id' => Concert::factory()->create()->id, 'name' => 'GA']);
        $type->tiers()->create(['name' => 'Standard', 'price' => 20.00, 'currency' => 'EUR']);

        $this->postJson('/api/checkout', [
            'currency' => 'EUR',
            'items'    => [['ticket_type_id' => $type->id, 'quantity' => 1]],
        ])->assertStatus(422)->assertJsonValidationErrors(['customer.name', 'customer.email']);

        expect(Order::count())->toBe(0);
    });

    it('refuses a sent address in a country the band does not ship to', function () {
        ShippingCountries::set(['PL']);

        $this->postJson('/api/checkout', [
            'currency' => 'EUR',
            'items'    => [['shop_item_id' => basketItem()->id, 'quantity' => 1]],
            'customer' => ['shipping_address' => ['line1' => 'A', 'city' => 'B', 'postal_code' => '1', 'country' => 'us']],
        ])->assertStatus(422)
            ->assertJsonPath('code', 'country_not_shipped')
            ->assertJsonValidationErrors('customer.shipping_address.country');
    });

    it('refuses a sent address that is incomplete rather than dropping it', function () {
        $this->postJson('/api/checkout', [
            'currency' => 'EUR',
            'items'    => [['shop_item_id' => basketItem()->id, 'quantity' => 1]],
            'customer' => ['shipping_address' => ['line1' => 'A', 'city' => 'B', 'country' => 'PL']],
        ])->assertStatus(422)->assertJsonValidationErrors('customer.shipping_address.postal_code');
    });

    it('treats an all-null address, as the ticket form sends, as none', function () {
        $this->postJson('/api/checkout', [
            'currency' => 'EUR',
            'items'    => [['shop_item_id' => basketItem()->id, 'quantity' => 1]],
            'customer' => ['shipping_address' => ['line1' => null, 'city' => null, 'postal_code' => null, 'country' => null]],
        ])->assertSuccessful();

        expect($this->sessionParams)->toHaveKey('shipping_address_collection');
    });

    it('still refuses an email that is not one', function () {
        $this->postJson('/api/checkout', [
            'currency' => 'EUR',
            'items'    => [['shop_item_id' => basketItem()->id, 'quantity' => 1]],
            'customer' => ['email' => 'not-an-email'],
        ])->assertStatus(422)->assertJsonValidationErrors('customer.email');
    });
});

describe('the webhook copies what Stripe collected', function () {
    function completedSession(Order $order, array $session): array
    {
        return [
            'type' => 'checkout.session.completed',
            'data' => ['object' => array_merge([
                'id'             => 'cs_test_basket',
                'payment_intent' => 'pi_test_basket',
                'metadata'       => ['order_uuid' => $order->uuid],
            ], $session)],
        ];
    }

    function postWebhook($test, array $event): void
    {
        config(['services.stripe.webhook_secret' => 'whsec_basket']);
        $payload = json_encode($event);
        $test->withHeaders(['Stripe-Signature' => makeStripeSignature($payload, 'whsec_basket')])
            ->postJson('/api/webhooks/stripe', json_decode($payload, true))
            ->assertSuccessful();
    }

    it('fills the email, name and shipping address of a basket order', function () {
        $order = Order::factory()->create(['email' => null, 'name' => null, 'shipping_address' => null]);

        postWebhook($this, completedSession($order, [
            'customer_details' => ['email' => 'buyer@example.com', 'name' => 'Card Holder'],
            'shipping_details' => [
                'name'    => 'Ship To',
                'address' => ['line1' => 'Ul. 1', 'line2' => null, 'city' => 'Kraków', 'state' => null, 'postal_code' => '30-001', 'country' => 'PL'],
            ],
        ]));

        $order->refresh();
        expect($order->status)->toBe(OrderStatus::Paid)
            ->and($order->email)->toBe('buyer@example.com')
            ->and($order->name)->toBe('Card Holder')
            ->and($order->shipping_address['line1'])->toBe('Ul. 1')
            ->and($order->shipping_address['name'])->toBe('Ship To')
            ->and($order->shipping_address['country'])->toBe('PL');
    });

    it('reads the shipping details where newer API versions put them', function () {
        $order = Order::factory()->create(['email' => null, 'name' => null, 'shipping_address' => null]);

        postWebhook($this, completedSession($order, [
            'customer_details'      => ['email' => 'buyer@example.com', 'name' => null],
            'collected_information' => ['shipping_details' => [
                'name'    => 'Ship To',
                'address' => ['line1' => 'Str. 2', 'city' => 'Berlin', 'postal_code' => '10115', 'country' => 'DE'],
            ]],
        ]));

        $order->refresh();
        expect($order->name)->toBe('Ship To')
            ->and($order->shipping_address['city'])->toBe('Berlin');
    });

    it('never overwrites what checkout already had', function () {
        $order = Order::factory()->create(['email' => 'typed@example.com', 'name' => 'Typed']);
        $address = $order->shipping_address;

        postWebhook($this, completedSession($order, [
            'customer_details' => ['email' => 'other@example.com', 'name' => 'Other'],
            'shipping_details' => ['name' => 'X', 'address' => ['line1' => 'Elsewhere', 'city' => 'Y', 'postal_code' => '1', 'country' => 'FR']],
        ]));

        $order->refresh();
        expect($order->email)->toBe('typed@example.com')
            ->and($order->name)->toBe('Typed')
            ->and($order->shipping_address)->toBe($address);
    });

    it('fills the order before its tickets copy the holder', function () {
        $type = ConcertTicketType::create(['concert_id' => Concert::factory()->create()->id, 'name' => 'GA']);
        $tier = $type->tiers()->create(['name' => 'Standard', 'price' => 20.00, 'currency' => 'EUR']);
        $order = Order::factory()->create(['email' => null, 'name' => null, 'shipping_address' => null]);
        $order->items()->create([
            'concert_ticket_type_id'       => $type->id,
            'concert_ticket_price_tier_id' => $tier->id,
            'name'                         => 'GA',
            'variant_label'                => 'Standard',
            'price'                        => 20.00,
            'currency'                     => 'EUR',
            'quantity'                     => 1,
        ]);

        postWebhook($this, completedSession($order, [
            'customer_details' => ['email' => 'buyer@example.com', 'name' => 'Card Holder'],
        ]));

        $ticket = Ticket::firstOrFail();
        expect($ticket->holder_email)->toBe('buyer@example.com')
            ->and($ticket->holder_name)->toBe('Card Holder');
    });
});

describe('the shipping countries setting', function () {
    it('needs a signed-in admin', function () {
        $this->getJson('/api/shop-shipping-countries')->assertUnauthorized();

        Passport::actingAs(User::factory()->create(['role' => 'member']));
        $this->getJson('/api/shop-shipping-countries')->assertForbidden();
    });

    it('starts at the EU plus the UK, Switzerland and Norway', function () {
        $this->actingAsAdmin();

        $countries = $this->getJson('/api/shop-shipping-countries')->assertSuccessful()->json('countries');

        expect($countries)->toHaveCount(30)->toContain('PL', 'DE', 'GB', 'CH', 'NO')->not->toContain('US');
    });

    it('serves the codes Stripe ships to, so the admin offers no other', function () {
        $this->actingAsAdmin();

        $supported = $this->getJson('/api/shop-shipping-countries')->json('supported');

        expect($supported)->toContain('PL', 'US', 'XK')->not->toContain('IR', 'CU', 'EU', 'UN', 'ZZ')
            ->and(array_diff(ShippingCountries::DEFAULT, $supported))->toBe([]);
    });

    it('stores the list upper-cased, in order', function () {
        $this->actingAsAdmin();

        $this->putJson('/api/shop-shipping-countries', ['countries' => ['pl', 'US', 'jp']])
            ->assertSuccessful()
            ->assertJsonPath('countries', ['PL', 'US', 'JP']);

        expect(ShippingCountries::get())->toBe(['PL', 'US', 'JP']);
    });

    it('refuses an empty list, a malformed code and a duplicate', function (array $countries) {
        $this->actingAsAdmin();

        $this->putJson('/api/shop-shipping-countries', ['countries' => $countries])->assertStatus(422);
    })->with([
        'empty'     => [[]],
        'three'     => [['POL']],
        'digits'    => [['P1']],
        'duplicate' => [['PL', 'pl']],
        // Intl names these, Stripe refuses them — one would stop every checkout.
        'not shipped by Stripe' => [['PL', 'IR']],
        'not a country'         => [['EU']],
    ]);
});
