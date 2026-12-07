<?php

namespace App\Http\Controllers;

use App\Enums\OrderStatus;
use App\Jobs\SendTicketConfirmationEmail;
use App\Models\ConcertTicketPriceTier;
use App\Models\ConcertTicketType;
use App\Models\Order;
use App\Models\OrderItem;
use App\Models\PresaleCode;
use App\Models\PromoCode;
use App\Models\ShopItem;
use App\Models\ShopItemVariant;
use App\Models\Ticket;
use App\Services\StripeService;
use App\Support\ShippingCountries;
use App\Support\ShopSwitch;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Stripe\Exception\SignatureVerificationException;
use Stripe\Webhook;

class CheckoutController extends Controller
{
    public function __construct(private StripeService $stripe) {}

    public function checkout(Request $request): \Illuminate\Http\JsonResponse
    {
        $validated = $request->validate([
            'currency'                              => 'required|string|size:3',
            'items'                                 => 'required|array|min:1',
            'items.*.shop_item_id'                  => 'nullable|integer|exists:shop_items,id',
            'items.*.shop_item_variant_id'          => 'nullable|integer|exists:shop_item_variants,id',
            'items.*.ticket_type_id'                => 'nullable|integer|exists:concert_ticket_types,id',
            'items.*.ticket_price_tier_id'          => 'nullable|integer|exists:concert_ticket_price_tiers,id',
            'items.*.presale_code'                  => 'nullable|string|max:64',
            'items.*.quantity'                      => 'required|integer|min:1|max:100',
            // Optional: a basket checkout sends none of these and Stripe
            // collects them; the webhook copies them onto the order.
            'customer'                              => 'sometimes|array',
            'customer.name'                         => 'nullable|string|max:255',
            'customer.email'                        => 'nullable|email|max:255',
            'customer.shipping_address.line1'       => 'nullable|string|max:255',
            'customer.shipping_address.line2'       => 'nullable|string|max:255',
            'customer.shipping_address.city'        => 'nullable|string|max:255',
            'customer.shipping_address.postal_code' => 'nullable|string|max:20',
            'customer.shipping_address.country'     => 'nullable|string|size:2',
            'promo_code'                            => 'nullable|string|max:32',
            'presale_code'                          => 'nullable|string|max:64',
        ]);

        $currency  = strtoupper($validated['currency']);
        $customer  = $validated['customer'] ?? [];
        $items     = $validated['items'];

        // Determine whether cart has any shop items (require shipping only for those)
        $hasShopItems = collect($items)->contains(fn ($i) => !empty($i['shop_item_id']));

        // A switched-off shop sells nothing, but tickets in the same checkout
        // are not the shop's and still sell on their own.
        if ($hasShopItems && ! ShopSwitch::on()) {
            return response()->json([
                'message' => 'The shop is closed.',
                'code'    => 'shop_closed',
                'errors'  => ['items' => ['The shop is closed.']],
            ], 422);
        }

        // A ticket is issued to a named person: the concert page's form sends
        // both, and the webhook copies them onto every ticket, whose holder
        // columns cannot be empty. Stripe's own name field is optional.
        $hasTicketItems = collect($items)->contains(fn ($i) => ! empty($i['ticket_type_id']));
        if ($hasTicketItems) {
            $missing = array_values(array_filter(['name', 'email'], fn ($f) => empty($customer[$f])));
            if ($missing !== []) {
                return response()->json([
                    'message' => 'A ticket needs the holder\'s name and email.',
                    'errors'  => collect($missing)->mapWithKeys(fn ($f) => ["customer.{$f}" => ["Required for tickets."]])->all(),
                ], 422);
            }
        }

        // Shop items ship somewhere. With no address at all, Stripe asks the
        // fan for one, limited to the band's countries. An address that is
        // sent must be whole and inside those countries too, or the setting
        // would hold only for the basket.
        $addr         = array_filter($customer['shipping_address'] ?? [], fn ($v) => $v !== null && $v !== '');
        $addressGiven = $addr !== [];
        if ($hasShopItems && $addressGiven) {
            $incomplete = array_values(array_filter(['line1', 'city', 'postal_code', 'country'], fn ($f) => empty($addr[$f])));
            if ($incomplete !== []) {
                return response()->json([
                    'message' => 'Shipping address is incomplete.',
                    'errors'  => collect($incomplete)->mapWithKeys(fn ($f) => ["customer.shipping_address.{$f}" => ['Required for shop items.']])->all(),
                ], 422);
            }
            if (! ShippingCountries::allows($addr['country'])) {
                return response()->json([
                    'message' => 'The shop does not ship to this country.',
                    'code'    => 'country_not_shipped',
                    'errors'  => ['customer.shipping_address.country' => ['The shop does not ship to this country.']],
                ], 422);
            }
        }
        $stripeCollectsAddress = $hasShopItems && ! $addressGiven;

        // Validate promo code
        $promo = null;
        if (! empty($validated['promo_code'])) {
            $cartTicketTypeId = collect($items)
                ->filter(fn ($i) => !empty($i['ticket_type_id']))
                ->pluck('ticket_type_id')
                ->first();
            $promo = PromoCode::where('code', strtoupper($validated['promo_code']))->first();
            if (! $promo || ! $promo->isValid($cartTicketTypeId)) {
                return response()->json(['message' => 'Invalid or expired promo code.', 'errors' => ['promo_code' => ['Invalid or expired promo code.']]], 422);
            }
        }

        [$order, $lineItems, $discountAmount] = DB::transaction(function () use ($validated, $currency, $customer, $items, $promo, $hasShopItems, $addressGiven) {

            // Pre-load shop items and ticket types in bulk
            $shopItemIds   = array_filter(array_column($items, 'shop_item_id'));
            $ticketTypeIds = array_filter(array_column($items, 'ticket_type_id'));

            $shopItems  = $shopItemIds
                ? ShopItem::with(['prices', 'variants'])->lockForUpdate()->whereIn('id', $shopItemIds)->get()->keyBy('id')
                : collect();

            $ticketTypes = $ticketTypeIds
                ? ConcertTicketType::with(['tiers', 'concert.venue', 'concert.ticketTypes'])->lockForUpdate()->whereIn('id', $ticketTypeIds)->get()->keyBy('id')
                : collect();

            $total          = 0;
            $orderItemsData = [];
            $lineItemsArr   = [];

            // Track quantities per ticket type for max_per_order validation
            $ticketQtyByType = [];
            // Tickets claimed per presale code in this order, against max_uses
            $presaleQty = [];

            foreach ($items as $lineInput) {
                $qty = (int) $lineInput['quantity'];

                if (! empty($lineInput['shop_item_id'])) {
                    // ── Shop item ──────────────────────────────────────────────────
                    $shopItem = $shopItems->get($lineInput['shop_item_id']);
                    abort_if(! $shopItem || ! $shopItem->is_available, 422, 'Item not available.');

                    $variantId    = $lineInput['shop_item_variant_id'] ?? null;
                    $variantLabel = null;

                    if ($variantId !== null) {
                        $variant = ShopItemVariant::lockForUpdate()->find($variantId);
                        abort_unless($variant && $variant->shop_item_id === $shopItem->id, 422, 'Invalid variant.');
                        if ($variant->stock_quantity !== null && $variant->stock_quantity < $qty) {
                            abort(422, "Insufficient stock for variant {$variant->name}: {$variant->value}.");
                        }
                        $variantLabel = "{$variant->name}: {$variant->value}";
                    } else {
                        if ($shopItem->stock_quantity !== null && $shopItem->stock_quantity < $qty) {
                            abort(422, "Insufficient stock for {$shopItem->name}.");
                        }
                    }

                    $price = $shopItem->prices->firstWhere('currency', $currency);
                    abort_unless($price, 422, "Item {$shopItem->name} has no price in {$currency}.");

                    $total += $price->amount * $qty;

                    $orderItemsData[] = [
                        'shop_item_id'         => $shopItem->id,
                        'shop_item_variant_id' => $variantId,
                        'name'                 => $shopItem->name,
                        'variant_label'        => $variantLabel,
                        'price'                => $price->amount,
                        'currency'             => $currency,
                        'quantity'             => $qty,
                    ];

                    $lineItemsArr[] = [
                        'price_data' => [
                            'currency'     => strtolower($currency),
                            'unit_amount'  => (int) round($price->amount * 100),
                            'product_data' => [
                                'name' => $variantLabel ? "{$shopItem->name} ({$variantLabel})" : $shopItem->name,
                            ],
                        ],
                        'quantity' => $qty,
                    ];

                } elseif (! empty($lineInput['ticket_type_id'])) {
                    // ── Ticket item ────────────────────────────────────────────────
                    $ticketType = $ticketTypes->get($lineInput['ticket_type_id']);
                    abort_unless($ticketType, 422, 'Ticket type not found.');

                    // A presale code matters only for a ticket whose sale has not
                    // opened. On anything already on sale it is ignored, so an
                    // order-level code scoped to one concert cannot block another
                    // concert's tickets in the same cart.
                    $presale = null;
                    if ($ticketType->available_from && $ticketType->available_from->isFuture()) {
                        $presaleCodeStr = $lineInput['presale_code'] ?? $validated['presale_code'] ?? null;

                        if (! empty($presaleCodeStr)) {
                            $presale = PresaleCode::with('tiers')
                                ->where('code', $presaleCodeStr)
                                ->where(fn ($q) => $q
                                    ->where('concert_id', $ticketType->concert_id)
                                    ->orWhereNull('concert_id')
                                )
                                ->lockForUpdate()
                                ->first();

                            if (! $presale || ! $presale->isActive()) {
                                abort(422, 'Invalid or expired presale code.');
                            }
                        }

                        abort_unless($presale, 422, "Tickets for '{$ticketType->name}' are not on sale yet.");
                    }
                    if ($ticketType->on_sale_until && $ticketType->on_sale_until->isPast()) {
                        abort(422, "Tickets for '{$ticketType->name}' are no longer on sale.");
                    }

                    // Check max_per_order
                    if ($ticketType->max_per_order !== null) {
                        $ticketQtyByType[$ticketType->id] = ($ticketQtyByType[$ticketType->id] ?? 0) + $qty;
                        if ($ticketQtyByType[$ticketType->id] > $ticketType->max_per_order) {
                            abort(422, "Maximum {$ticketType->max_per_order} tickets per order for '{$ticketType->name}'.");
                        }
                    }

                    // Resolve active tier
                    $tierId = $lineInput['ticket_price_tier_id'] ?? null;
                    $tier   = $tierId ? $ticketType->tiers->firstWhere('id', $tierId) : $ticketType->activeTier();

                    abort_unless($tier, 422, "No ticket tier available for '{$ticketType->name}'.");

                    if ($presale && $presale->tiers->isNotEmpty() && ! $presale->tiers->contains('id', $tier->id)) {
                        abort(422, 'Presale code is not valid for the selected ticket tier.');
                    }

                    if (strtoupper($tier->currency) !== $currency) {
                        abort(422, 'Ticket currency does not match checkout currency.');
                    }

                    // One use per ticket. Uses are spent when payment is confirmed
                    // (webhook), so this only checks the order fits what is left.
                    if ($presale && $presale->max_uses !== null) {
                        $presaleQty[$presale->id] = ($presaleQty[$presale->id] ?? 0) + $qty;
                        if ($presale->used_count + $presaleQty[$presale->id] > $presale->max_uses) {
                            abort(422, 'Presale code does not have enough uses left for this order.');
                        }
                    }

                    // Check tier availability_count
                    if ($tier->available_count !== null) {
                        $sold = OrderItem::where('concert_ticket_price_tier_id', $tier->id)
                            ->whereHas('order', fn ($q) => $q->whereIn('status', ['paid', 'pending']))
                            ->lockForUpdate()
                            ->sum('quantity');
                        if (($sold + $qty) > $tier->available_count) {
                            $remaining = max(0, $tier->available_count - $sold);
                            abort(422, "Only {$remaining} tickets remaining in tier '{$tier->name}'.");
                        }
                    }

                    // Venue capacity check
                    $venue = $ticketType->concert?->venue;
                    if ($venue?->capacity) {
                        $totalSold = OrderItem::whereIn('concert_ticket_type_id', $ticketType->concert->ticketTypes->pluck('id'))
                            ->whereHas('order', fn ($q) => $q->whereIn('status', ['paid', 'pending']))
                            ->lockForUpdate()
                            ->sum('quantity');
                        if (($totalSold + $qty) > $venue->capacity) {
                            abort(422, "This event has reached its venue capacity of {$venue->capacity}.");
                        }
                    }

                    $total += (float) $tier->price * $qty;

                    // Each ticket is a separate order item (qty=1 per item for independent scanning)
                    for ($i = 0; $i < $qty; $i++) {
                        $orderItemsData[] = [
                            'concert_ticket_type_id'      => $ticketType->id,
                            'concert_ticket_price_tier_id'=> $tier->id,
                            'presale_code_id'             => $presale?->id,
                            'name'                        => $ticketType->name,
                            'variant_label'               => $tier->name,
                            'price'                       => $tier->price,
                            'currency'                    => strtoupper($tier->currency),
                            'quantity'                    => 1,
                        ];
                    }

                    $lineItemsArr[] = [
                        'price_data' => [
                            'currency'     => strtolower($tier->currency),
                            'unit_amount'  => (int) round((float) $tier->price * 100),
                            'product_data' => [
                                'name' => "{$ticketType->name} ({$tier->name})",
                            ],
                        ],
                        'quantity' => $qty,
                    ];
                } else {
                    abort(422, 'Each item must have either shop_item_id or ticket_type_id.');
                }
            }

            // Apply promo code discount
            $discountAmount = 0;
            $promoId        = null;
            if ($promo) {
                $discountAmount = round($total - $promo->applyTo($total), 2);
                $total          = round($total - $discountAmount, 2);
                $promoId        = $promo->id;
            }

            $shippingAddress = $hasShopItems && $addressGiven ? $customer['shipping_address'] : null;

            $order = Order::create([
                'email'           => $customer['email'] ?? null,
                'name'            => $customer['name'] ?? null,
                'status'          => OrderStatus::Pending,
                'currency'        => $currency,
                'total'           => $total,
                'shipping_address'=> $shippingAddress,
                'promo_code_id'   => $promoId,
                'discount_amount' => $discountAmount ?: null,
            ]);

            $order->items()->createMany($orderItemsData);

            return [$order, $lineItemsArr, $discountAmount];
        });

        $frontendUrl = rtrim(config('services.stripe.frontend_url'), '/');

        try {
            $params = [
                'mode'                 => 'payment',
                'payment_method_types' => ['card'],
                'line_items'           => $lineItems,
                'metadata'             => ['order_uuid' => $order->uuid],
                'success_url'          => "{$frontendUrl}/merch/success?session_id={CHECKOUT_SESSION_ID}&order_uuid={$order->uuid}",
                'cancel_url'           => "{$frontendUrl}/merch/cancel",
            ];

            // Stripe always asks for an email; one we already have is filled in.
            if (! empty($customer['email'])) {
                $params['customer_email'] = $customer['email'];
            }
            if ($stripeCollectsAddress) {
                $params['shipping_address_collection'] = ['allowed_countries' => ShippingCountries::get()];
            }

            // The promo goes to Stripe as one fixed-amount coupon for exactly the
            // discount stored on the order. Stripe rejects a negative line, and
            // scaling every unit price instead rounds per unit, so the charge
            // drifted a few cents from Order.total.
            if ($discountAmount > 0) {
                $params['discounts'] = [[
                    'coupon' => $this->stripe->createOneOffCoupon(
                        (int) round($discountAmount * 100),
                        $currency,
                        "Promo: {$promo->code}",
                    ),
                ]];
            }

            $session = $this->stripe->createCheckoutSession($params);
        } catch (\Exception $e) {
            $order->update(['status' => \App\Enums\OrderStatus::Cancelled]);
            return response()->json(['message' => 'Payment provider unavailable. Please try again.'], 503);
        }

        $order->update(['stripe_session_id' => $session->id]);

        return response()->json([
            'checkout_url' => $session->url,
            'order_uuid'   => $order->uuid,
        ]);
    }

    public function webhook(Request $request): \Illuminate\Http\JsonResponse
    {
        $payload   = $request->getContent();
        $sigHeader = $request->header('Stripe-Signature', '');

        try {
            $event = Webhook::constructEvent(
                $payload,
                $sigHeader,
                config('services.stripe.webhook_secret')
            );
        } catch (SignatureVerificationException $e) {
            return response()->json(['error' => 'Invalid signature'], 400);
        } catch (\UnexpectedValueException $e) {
            return response()->json(['error' => 'Invalid payload'], 400);
        }

        if ($event->type === 'checkout.session.completed') {
            $stripeSession = $event->data->object;
            $orderUuid     = $stripeSession->metadata->order_uuid ?? null;

            if (! $orderUuid) {
                return response()->json(['received' => true]);
            }

            $paidOrder = DB::transaction(function () use ($stripeSession, $orderUuid) {
                $order = Order::where('uuid', $orderUuid)
                    ->lockForUpdate()
                    ->with('items.shopItem', 'items.shopItemVariant')
                    ->first();

                if (! $order || $order->status !== OrderStatus::Pending) {
                    return null;
                }

                // What Stripe collected fills only what checkout did not
                // have, and must land before the tickets copy the holder.
                $order->update([
                    'status'                   => OrderStatus::Paid,
                    'stripe_payment_intent_id' => $stripeSession->payment_intent,
                    ...self::contactFromSession($stripeSession, $order),
                ]);

                foreach ($order->items as $item) {
                    // Decrement shop stock
                    if ($item->shopItemVariant && $item->shopItemVariant->stock_quantity !== null) {
                        ShopItemVariant::lockForUpdate()->find($item->shop_item_variant_id)
                            ?->decrement('stock_quantity', $item->quantity);
                    } elseif ($item->shopItem && $item->shopItem->stock_quantity !== null) {
                        ShopItem::lockForUpdate()->find($item->shop_item_id)
                            ?->decrement('stock_quantity', $item->quantity);
                    }

                    // Mint one Ticket row per unit for ticket-type order items.
                    if ($item->concert_ticket_type_id !== null) {
                        for ($i = 0; $i < $item->quantity; $i++) {
                            Ticket::create([
                                'uuid'                    => Str::uuid()->toString(),
                                'order_item_id'           => $item->id,
                                'concert_ticket_type_id'  => $item->concert_ticket_type_id,
                                'status'                  => 'active',
                                // Never null: checkout requires both for tickets,
                                // but a NOT NULL column must not be what decides
                                // whether a charged order gets its tickets.
                                'holder_email'            => $order->email ?? '',
                                'holder_name'             => $order->name ?? '',
                                'fan_account_id'          => null,
                            ]);
                        }
                    }
                }

                // Increment promo code usage now that payment is confirmed.
                if ($order->promo_code_id !== null) {
                    PromoCode::where('id', $order->promo_code_id)->increment('used_count');
                }

                // And presale codes, one use per ticket bought with one.
                $order->items()->whereNotNull('presale_code_id')->get()
                    ->countBy('presale_code_id')
                    ->each(fn (int $n, int $codeId) => PresaleCode::where('id', $codeId)->increment('used_count', $n));

                return $order;
            });

            // Dispatch confirmation email after the transaction commits.
            if ($paidOrder !== null) {
                SendTicketConfirmationEmail::dispatch($paidOrder);
            }
        }

        return response()->json(['received' => true]);
    }

    /**
     * The email, name and shipping address Stripe collected, for whichever of
     * them the order does not hold yet. Newer API versions moved the shipping
     * details under `collected_information`; both places are read.
     *
     * @return array<string, mixed>
     */
    private static function contactFromSession(object $session, Order $order): array
    {
        $details  = $session->customer_details ?? null;
        $shipping = $session->collected_information->shipping_details
            ?? $session->shipping_details
            ?? null;

        $fill = [];

        if (empty($order->email) && ! empty($details->email)) {
            $fill['email'] = $details->email;
        }
        if (empty($order->name)) {
            $name = $details->name ?? $shipping->name ?? null;
            if (! empty($name)) {
                $fill['name'] = $name;
            }
        }
        if (empty($order->shipping_address) && ! empty($shipping->address)) {
            $a = $shipping->address;
            $fill['shipping_address'] = [
                'name'        => $shipping->name ?? null,
                'line1'       => $a->line1 ?? null,
                'line2'       => $a->line2 ?? null,
                'city'        => $a->city ?? null,
                'state'       => $a->state ?? null,
                'postal_code' => $a->postal_code ?? null,
                'country'     => $a->country ?? null,
            ];
        }

        return $fill;
    }
}
