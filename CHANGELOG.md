# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [Unreleased] — 2027-01-02 (logo and name together in the website header)

### Added
- **The website header can show the logo, the band name or both.** *Band Profile → Logo* now has a separate switch for each. The name is switched on, so if you already show the logo, the name appears beside it after the next rebuild; switch it off to keep the logo alone. On screens where the full menu barely fits, the logo stands without the name.
- **The Logo tab now shows which logo is in the header, and why.** A logo chosen as *Website logo* comes before the default one, so making another logo the default did not change the header, and nothing said so.

## [Unreleased] — 2027-01-01 (the band's logo in the website header)

### Added
- **The website can show your logo in the top-left corner.** A new switch under *Band Profile → Logo* puts the logo there in place of the band's name; switch it off and the name is back. It uses the logo chosen as *Website logo*, or the default one. The header is dark, so a light version of the logo works best. The switch starts off, so nothing changes until you turn it on, and as with other changes the public site has to be rebuilt to show it.

### Fixed
- **Saving something on the Logo tab no longer drops unsaved edits on the other Band Profile tabs.** Uploading a logo or saving the logo settings used to reload the whole form, so a bio you had not saved yet was lost.
- **Deleting a logo no longer leaves a broken picture on the website.** The file was removed at once, while the public pages still showed it until the next rebuild. It is now cleaned up a week after you delete the logo, once the site has been rebuilt.

## [Unreleased] — 2026-12-30 (old member photos are cleaned up)

### Fixed
- **Old band member photos are now cleaned up from the server.** Until now every photo ever uploaded for a band member stayed there for good, also after it was replaced or the member was deleted, and could still be opened by its address. A photo is now deleted a week after it was replaced or removed, once the public site has been rebuilt, so the site never shows a missing picture in between. Photos replaced before this change are cleaned up too.

## [Unreleased] — 2026-12-30 (musicians upload their own photo)

### Added
- **Musicians with an account can change their own photo on My Profile.** They can upload a new one or remove it, for their own profile only. An admin can still change anyone's under Band Members.

### Fixed
- **A photo that fails to upload no longer deletes the current one.** On Band Members, choosing a new photo that was then rejected, for example a file over 4 MB, removed the old photo and left the member with none. The old photo now stays until the new one is stored.

## [Unreleased] — 2026-12-24 (a bio written in one language shows on both sites)

### Fixed
- **A band bio written only in Polish now shows on the English site too.** The short bio on the home page, the bio on About and the one in the press kit were missing there. If you wrote at least one length in English, About still uses that one: a different length in the right language comes before the chosen length in the other. The press kit keeps its bio in one language, as before: the content language you were working in when you created the version, or the other one if that has no bio at all. A press kit you have already published stays as it was; create a new version to pick this up.

## [Unreleased] — 2026-12-24 (news written in one language shows on both sites)

### Fixed
- **A news post written in one language no longer has a blank title on the other site.** A post with only a Polish title and intro showed an empty heading on the English site: in the News list, on the post's own page and in the browser tab. Now the title and intro you did write are shown there, as the text of the post already was. Add the other language whenever you like and it takes over.

## [Unreleased] — 2026-12-24 (releases written in one language show on both sites)

### Fixed
- **A release with a title in one language no longer has a blank name on the other site.** If you filled in only the Polish title, the English pages showed an empty heading on the release's own page, an empty name on the Music page and in the browser tab, and nothing after "Release" where a news post or the press kit named it. Now the title you did write is shown, and the same goes for the description. Fill in the other language whenever you like and it takes over. A press kit you have already published stays as it was; create a new version to pick this up.

## [Unreleased] — 2026-12-24 (Promotion: a warning before group texts are cleared)

### Changed
- **You are asked before group texts are cleared.** Changing an announcement's post text or its *Rules for the assistant* deletes the texts already written for posts that are still planned, because they may state an old hour or price. Until now that happened without a word, even to a text you had corrected by hand. Now a window names the groups that would lose their text. *Save and clear* goes ahead; *Cancel* takes you back to the form with your changes still in it. Nothing is asked when there is nothing to lose, or when you change only the name or the link.

## [Unreleased] — 2026-12-24 (Promotion: edit a group's text before posting)

### Added
- **You can edit a group's text before you post it.** Every planned post in *Promotion* now has an *Edit text* button. It opens the same window as *Details*, where you can correct the version the assistant wrote, or type your own text for that group from scratch. *Copy post* then copies exactly what you saved, with the counted link. Before, the text could be changed by hand only after the post was marked as posted.
- **Good to know:** *New version* replaces your edit with a fresh text from the assistant, and changing the announcement's own text or its rules clears the texts of posts that are still planned.

## [Unreleased] — 2026-12-23 (one video is a "Video"; played shows move to the end of a post)

### Changed
- **A played show moves to the end of a news post.** A show still to come keeps its card right under the text, as before. Once the show has been played, the card goes to the very bottom of the article, below the linked albums and videos. It happens by itself the day after the show: you do not need to save or rebuild anything.

### Fixed
- **One video is no longer headed "Videos".** A heading over a single item is now singular: "Video" above one video in a news post, on a show, release, merch, member and EPK page and on the Videos and Music pages; "Upcoming show" and "Played show" on Shows and the home page; "Photo" and "Gig" on release, member and EPK pages. Polish follows the same rule ("Nagranie", "Nadchodzący koncert", "Zdjęcie").
- **"1 photos" is now "1 photo".** Numbers are followed by the right word: photos on album cards and album pages, tracks in the discography, songs in a setlist, views under a video, *shows played* and *cities* on Shows, *Shows played* and *Years on stage* on About, and the photo and platform counts in the press kit window. Polish gets all three forms: "1 zdjęcie", "2 zdjęcia", "5 zdjęć".
- **Your own wording stays yours.** Each of these texts has extra fields in *Website Modules*: "…: when there is only one" and, for the words after a number, "…: for 2, 3 or 4 (Polish)". If you rewrote a text and left those fields empty, your wording is shown for every count.

## [Unreleased] — 2026-12-23 (Promotion: dates follow the language of the group's version)

### Changed
- **Dates are written in the language of each group's version.** When the assistant writes an English version of a Polish announcement, "14 lutego" becomes "14 February" instead of staying in Polish. The day, month and year never change, and names of people, bands, venues and events are left as you wrote them. To keep dates exactly as written, say so in *Rules for the assistant*.


## [Unreleased] — 2026-12-23 (Promotion: a stricter check for links the assistant adds)

### Fixed
- **The assistant can no longer slip a link of its own into a group's version.** A version is refused when it holds a link, a web address written without `http` (like `example.com/page`) or an e-mail address that you did not write yourself. Before, such an address got through, and so did a shortened form of one of your own links. Links and addresses from your announcement, your rules for the assistant and the group's notes are still kept, however they are written.

## [Unreleased] — 2026-12-23 (Promotion: a version of the post for each group, and more)

### Added
- **A different text for every group.** *Copy post* now has the assistant write its own version of your text for each group, so no two groups get the same post. Facts stay as you wrote them: names, dates, times, places and prices. The version is kept with the group, shown under its name, and you can edit it in *Details* or ask for a *New version*. If you change the announcement's text or rules, the versions of posts you have not made yet are written again on the next copy. If the assistant is unavailable, your own text is copied as written. Only for accounts that may use the assistant.
- **Rules for the assistant.** A new field on the announcement says how those versions should be written: language, tone, what to leave out. Each group's own rules and countries are passed along as well.
- **Paste a link, get the name and the text.** In a new announcement, paste the link first: the page's title goes into the name and its description into the post text. Only empty fields are filled, so nothing you typed is replaced. *Fill from link* does the same on request. Some sites, Facebook above all, may show only a login page to our server, so check the text before you save.
- **See where a visit came from.** When a post points at a page of your own website, each group's link now tells the site which group and which announcement the visitor came from. Google Analytics shows it as the source and the campaign. Links to other sites are passed on unchanged.
- **Groups you are waiting to join.** Mark a group as *asked to join, still waiting*. It appears on *To check* and on the dashboard until you press *I'm in*.
- **A group can be added only once.** Adding a group whose link is already on the list is refused and names the existing entry, however the link was copied (with or without `www`, from the mobile site, with tracking at the end). If that entry is archived, restore it instead.
- **Countries on groups.** Tag each group with one or more countries, or as *International*. The *Groups* tab and the list of groups in an announcement can then be narrowed to one country. A group you already ticked stays on the list.
- **Groups you never posted in.** The *Groups* tab marks them *No posts yet* and can show only those, or only the groups you are waiting to join. The list of groups in an announcement shows how many posts each one already has.

## [Unreleased] — 2026-12-23 (Promotion: a logbook for group posts)

### Added
- **Promotion: keep track of what you post in Facebook groups.** A new *Promotion* page (under News & Content) is a logbook for posts in ska groups and similar places. Facebook does not let any app post to a group or read one, so you still post there yourself — the page remembers what went where.
- **Groups, defined once.** Add each group with its link, whether its admins approve posts first, and its rules ("promo only on Fridays").
- **One announcement, many groups.** Write the post once, tick the groups, then work down the list: *Copy post*, *Open group*, *Posted*.
- **Waiting for approval.** In a moderated group a post waits until you mark it *live* or *rejected*. The *To check* tab lists everything still waiting, and the dashboard shows a reminder.
- **Was it worth it?** A week after a post goes live it comes back to *To check* for a quick verdict: nothing, a few likes, a real conversation, or it led to something. You can add a note.
- **Counted clicks.** Give the announcement a link (a show, a video, a ticket shop) and each group gets its own short link to it. The page counts how many people came through each one. No cookies, and nothing about the visitor is stored.
- **A scorecard per group.** The *Groups* tab shows posts, posts never approved, conversations, leads and clicks for every group, sorted by how much it gave back — so you can see where posting again is worth it.

## [Unreleased] — 2026-12-22 (one video fills its section)

### Fixed
- **A lone video fills its row everywhere.** When a news post, show, release, band member, merch item or the press kit has just one video, the player now spans the full width instead of half of it. On wide pages its height is limited so it fits on the screen. Two or more videos still sit side by side.

## [Unreleased] — 2026-12-15 (one product fills the shop)

### Changed
- **A lone product fills the shop page.** When the shop has just one product on sale, its card now spans the full width: the photo sits on the left at a good size, with a larger name and price beside it. On phones the name goes under the photo. Two or more products still sit side by side.

## [Unreleased] — 2026-12-15 (About page: one member or contact fills the row)

### Changed
- **A lone band member fills the About page line-up.** With just one current member, their card now spans the full width: the photo sits on the left at a good size, with a larger name and their instruments beside it. On phones it stacks like any other card. Two or more members still sit side by side.
- **A lone contact fills its row.** If only the booking email or only the press email is set, its box now spans the full width instead of half of it.

## [Unreleased] — 2026-12-15 (one release fills the home page)

### Changed
- **A lone release fills the home page's Music block.** When there is just one release to show, its card now spans the full width: the cover sits on the left at a good size, with a larger title beside it. On phones the title goes under the cover. Two or more releases still sit side by side. Shows and news on the home page were already full-width lists, so they are unchanged.

## [Unreleased] — 2026-12-15 (one music video fills the Music page)

### Changed
- **A lone music video fills the Music page.** When the Music page has just one music video, its card now spans the full width with a larger picture, kept to a sensible height. Two or more still sit side by side.

## [Unreleased] — 2026-12-15 (one video fills the Videos page)

### Changed
- **A lone video fills the Videos page.** When the Videos page has just one video, its card now spans the full width with a larger picture, kept to a sensible height. Two or more videos still sit side by side.

## [Unreleased] — 2026-12-15 (one album fills the gallery)

### Changed
- **A lone album fills the gallery.** When the gallery holds just one album, or a category you pick leaves just one, its card now spans the full width with a larger picture, kept to a sensible height. Two or more albums still sit side by side.

## [Unreleased] — 2026-12-15 (album page "See also")

### Changed
- **A single "See also" link fills the album page.** When only one news post, show, release or merch item links a photo album, its "See also" card on the album's page now spans the full width. Two or more links still sit side by side.

## [Unreleased] — 2026-12-15 (photo albums on merch pages)

### Changed
- **One linked album fills the merch page too.** A merch item that links just one photo album now shows its card across the full width of the page, like news posts, shows and releases. Two or more albums still sit side by side.

## [Unreleased] — 2026-12-15 (photo albums on shows and releases)

### Changed
- **One linked album fills the show or release page too.** Like news posts, a show or release that links just one photo album now shows its card across the full width of the page. Its picture is kept to a sensible height, so it never fills the whole screen. Two or more albums still sit side by side.
- **More room above "Photos" on shows and releases.** The album section now has clear space above its heading, so it doesn't run into the section before it.

## [Unreleased] — 2026-12-15 (photo albums in news posts)

### Changed
- **One linked album fills the whole news post.** When a news post links just one photo album, its card now spans the full width of the article instead of half of it. Two or more albums still sit side by side as before.
- **More room above "Photos".** The photo albums at the end of a news post now have clear space above their heading, so it no longer runs into the text.

## [Unreleased] — 2026-12-15 (photo albums: English titles, gallery switch, gallery order)

### Added
- **Album titles in English and Polish.** New and edited photo albums have a title box for each language, like releases and news. The English gallery shows the English title, the Polish gallery the Polish one, and an album with only one title shows that one in both. Each language's web address follows its own title. Titles of your existing albums were kept as the Polish title, so add English ones whenever you like.
- **"Show in public gallery" switch.** Every album has it, on by default. Switch it off to keep an album out of the gallery listing. Its page still exists, and posts and shows that link to it still show it. The album list marks these albums "Not in gallery".
- **You choose the gallery's order.** On Photo Albums, drag an album by its ⠿ handle (or focus the handle and use the arrow keys), then click "Save gallery order". The public gallery shows albums in that order. New albums go to the top. Your current gallery order (newest first) was kept as the starting point.

## [Unreleased] — 2026-12-12 (calendars load again)

### Fixed
- **Google Calendars actually load.** On the live site, no member calendar and no band calendar could be read, so every date showed as free on the booking calendar and the admin calendar stayed empty. The server was trying a connection it cannot make and never tried the one that works. Busy days now show up. The same fix applies to importing a press release from a link and to the assistant's news feeds.

## [Unreleased] — 2026-12-12 (band calendar beside your own)

### Added
- **A band calendar beside everyone's own.** The Band Calendar page has a new "Band calendar (iCal address)" field for the shared unavailability calendar. Its busy days count on the website's booking calendar and in the admin together with each member's own calendar, so members keep their personal calendar linked in their profile. Band-calendar entries show in grey as "Band calendar", titled the way they were written (for example "Kuba – wedding"). Only admins can see the address.

## [Unreleased] — 2026-12-12 (shared unavailability calendar)

### Added
- **How to join the shared unavailability calendar.** The band now has one Google Calendar, "Skanking Storks – unavailability", for marking the days you can't play. The Band Calendar page has a fold-out panel explaining how to accept the invitation, see it on your phone, and mark a date (an all-day event with your name in the title). It also tells the admin how to add a new member and how to make busy days show on the website.

## [Unreleased] — 2026-12-10 (admin menu grouped by task, and this page)

### Changed
- **The admin menu is grouped by what you came to do.** News & Content (Posts first, then Comments, Newsletter, Shop, Authors & Contacts), Shows (Concerts, Setlists, Tech Rider, Band Calendar, Tours, Door Check), Your Band (profile, members, releases, videos, photos, Press, Pitch Generator), Website (modules, hero images, FAQ) and Settings, which also holds the lists the forms pick from (Venues, Other Bands, Tags, Instruments). Getting a gig ready no longer means hopping across three groups, and the Shop is no longer filed under Settings.
- **Every group starts open.** Fold the ones you don't use; the menu remembers your folds per account, and the page you are on always shows its group without undoing your fold.
- **Band members see a "You" group** with their own profile and stage setups.

### Added
- **Fan Accounts is in the menu** (under Settings). The page existed but nothing linked to it.
- **What's new.** This page: every change to the website and the panel, newest first, linked at the bottom of the menu. A dot next to the link means there are changes you have not seen yet.
- **The menu follows Website modules.** Switch a section off there and its screen leaves the menu too: the Shop, Newsletter and Press. A note under the menu lists what is hidden and links to Website modules to switch it back on. Videos and Photos stay in the menu either way, because concert and news pages still show the clips and albums linked to them. So does Comments, which is where you switch comments back on and look after the ones already posted.

## [Unreleased] — 2026-12-10 (smaller checks on tablets)

### Changed
- **Tablets get the smaller checks too.** The 10px squares now apply up to 900px wide (a tablet held upright), not just on phones.

## [Unreleased] — 2026-12-10 (smaller checks on phones)

### Changed
- **Smaller checks on phones.** On screens narrower than 700px the checker strips are shorter, with 10px squares instead of 14px. Still two rows of checks.

## [Unreleased] — 2026-12-09 (bigger checks, never stacked)

### Changed
- **The checker strips are taller, with bigger squares.** Every strip on the site is now the same height (they were two different heights) and shows exactly two rows of checks, each square about twice the size it was. The footer leaves the same room under its strip as before.

### Fixed
- **No more double checker strips.** Two strips sometimes met and read as four rows of checks: around an empty homepage section (for example no releases yet), at the bottom of the homepage above the footer's own strip, and on the Shows page when there were no past shows. A strip now appears only where a section actually is.

## [Unreleased] — 2026-12-09 (checker strips are chessboards again)

### Fixed
- **The two-tone checker strips look like a chessboard again.** On the homepage they had become a single row of blocks, and on other pages (About, Contact, Shows, News, posts, releases, the footer) the squares were stretched into flat bricks. Every strip is now two rows of square checks, as in the original design.
- **No checker strip under the scrolling bar.** The bar now divides the homepage header from the shows on its own; the strip appears there only when the bar is switched off.

## [Unreleased] — 2026-12-09 (homepage scrolling bar)

### Added
- **The scrolling bar is back on the homepage, with an on/off switch.** The strip of scrolling phrases under the homepage header ("SKA ✦ SKA-JAZZ ✦ ROCKSTEADY") went missing when the public site moved to its new engine in September. It now returns, and can be switched off in Website Modules → Homepage → Section visibility → "Scrolling bar". Its phrases are editable there too, one per line, in each language. Visitors can pause it with the button at its right end, and it stays still for anyone whose device asks for reduced motion.

## [Unreleased] — 2026-12-09 (footer copyright spacing)

### Fixed
- **The footer copyright line has its space back.** It read "© 2026Skanking Storks" on every page; it now reads "© 2026 Skanking Storks".

## [Unreleased] — 2026-12-08 (live search and a one-line tag row on News)

### Added
- **News search shows matches as you type.** Up to ten matching posts appear in a list under the search box; click one to open it. "Find more posts" (or Enter) shows every match in the grid below, as the search did before. With a tag selected, only that tag's posts are searched.
- **The News tags fit on one line beside the search box.** The most recently used tags come first, as many as fit; the rest are behind "All tags", which opens a list of every tag. A tag picked there shows in the row as the active one. On phones a single "Tags" button opens the same list.

### Fixed
- **Closing a pop-up on the public site puts keyboard focus back where it was.** After closing the availability calendar, the press kit or a poster, focus used to jump to the top of the page; it now returns to the button that opened it.

## [Unreleased] — 2026-12-08 (no ticket links after the concert)

### Fixed
- **"Buy tickets" disappears once a concert is over.** A show page, the Shows list and a news post's concert card kept offering tickets after the concert had passed, until something else made the site rebuild. Clicking through led to a sale the shop refuses. Ticket links now stay up through the concert day and are gone from the day after, with no rebuild needed. A show also stays under "Upcoming", with its tickets, for its whole day. It used to move to past shows and lose its tickets from 1 a.m. on the concert day.

## [Unreleased] — 2026-12-07 (deploys can be started by hand)

### Added
- **A deploy can be started by hand** (`gh workflow run deploy.yml --ref main`, or *Run workflow* in GitHub Actions). One merge today produced no deploy at all and there was nothing to re-run; now there is. Only `main` is ever deployed this way.

## [Unreleased] — 2026-12-07 (no broken links while the site updates)

### Fixed
- **Links no longer break for a moment while the site updates.** The new version of the site was copied over the live one file by file, so for a second or two a page could link to one not copied yet — a new show in the list whose own page still answered "not found". The new version is now prepared alongside the live one and switched in all at once.

## [Unreleased] — 2026-12-07 (changes are no longer lost when a rebuild cannot start)

### Fixed
- **Unpublished changes stay listed until they reach the site.** When the public site could not start a rebuild — one already running, or the site briefly unreachable — the admin still cleared its list of changes waiting to go live, so those changes never appeared on the site and nothing said so. The list is now kept until a rebuild actually starts, and pressing Rebuild says when it could not start one.

## [Unreleased] — 2026-12-07 (a stuck site rebuild is stopped properly)

### Fixed
- **A site rebuild that takes too long is now stopped completely.** After five minutes, the admin's Rebuild was reported as failed, but the rebuild itself kept running in the background. Pressing Rebuild again then started a second one alongside it, and the two could publish a half-finished site. A rebuild that times out is now stopped, all of it, before Rebuild can be pressed again.

## [Unreleased] — 2026-12-07 (the site stays up during deploys)

### Fixed
- **The public site no longer goes down while an update is installed.** Every update rebuilt the site from scratch, and visitors saw "We'll be back soon" for a minute or two until it finished. The previous version of the site now stays online during the rebuild and is replaced the moment the new one is ready.
- **A site that fails to rebuild no longer goes unnoticed.** Because the old version now stays online, a failed rebuild would have looked like a working site. The update itself now reports a failure when the new site was not published, which opens the usual deploy-failure issue on GitHub.

## [Unreleased] — 2026-12-07 (merch can be ordered from the basket)

### Fixed
- **Fans can buy merch from the basket.** Pressing Checkout in the basket never reached the payment page: the basket sent the order without the buyer's name, email or address, and the order was refused every time. The basket now goes straight to Stripe's payment page, which asks for the email, name and shipping address itself; they are copied onto the order once payment goes through.

### Added
- **Shipping countries in the admin.** *Shop → Shipping* lists the countries a fan can send merch to on the payment page. It starts with the EU, the UK, Switzerland and Norway. Changes apply to the next checkout, with no site rebuild.

## [Unreleased] — 2026-12-07 (no cart without a shop)

### Fixed
- **The shopping cart icon disappears when the shop is switched off.** The cart in the top bar showed on every page even with the shop disabled in Website modules, and opened an empty basket. It now appears only while the shop is on, like the Shop link beside it.
- **A switched-off shop takes no orders.** Checkout used to accept shop items whatever the switch said, so an order could still be placed from a basket filled earlier or by calling the site's checkout directly. It now refuses them while the shop is off. Concert tickets are not affected and keep selling.
- **Checkout from the basket no longer fails silently.** When the shop refused an order, pressing Checkout did nothing at all; the basket now says the checkout failed.

## [Unreleased] — 2026-12-02 (a failed news save keeps its pictures)

### Fixed
- **A news article no longer loses a picture when saving it fails.** Pictures removed from an article were deleted from the server before the save had finished; if the save then failed, the article stayed as it was but pointed at a deleted picture. They are now deleted only once the save has gone through.
- **A picture still used somewhere else is never deleted.** Removing a picture from one article, replacing an article's main image, or deleting an article now leaves a file alone while another article (or the same one, elsewhere on the page) still shows it.

## [Unreleased] — 2026-12-02 (band members are described by what they play)

### Changed
- **A band member is described by their instruments, not by a separate "Role".** The Role field is gone from the member form and My Profile. Everywhere a member's role used to show (the About page, a member's own page, the admin's member list, the band calendar, the printed QR card and the tech rider sheet), their instruments show instead, main instrument first.
- **Polish no longer appears on the English site under a member's name.** The role was typed once, in one language; instrument names are translated.
- **Every member needs at least one instrument** (vocals count). Before, a role on its own was enough.

### Removed
- **The members' role text.** It only repeated the instruments. Published tech riders keep printing correctly.

## [Unreleased] — 2026-12-01 (one switch for all news comments)

### Added
- **Comments can be switched off for the whole site in one click**, at the top of the Comments page or under Website modules as *Comments*. Switched off, every comment section disappears from the site at once and nobody can post, with no rebuild needed. Existing comments are kept and can still be moderated.
- **Switching comments back on restores each post as it was.** A post's own "Allow comments" setting is kept while comments are off; the post editor simply hides it, since there is nothing to decide.
- **A band that does not want comments at all** can leave the switch off. On an existing site it starts switched on, so nothing changes until someone switches it off.

## [Unreleased] — 2026-11-27 (news articles tell search engines their dates)

### Added
- **News articles tell search engines and link previews when they were published and last changed.** The last change counts only edits to the title, intro, main image or text of a published article, not pinning it or changing its links or settings. Articles edited before this update show their publication date only.
- **The sitemap says when each article last changed**, and dates across the news pages are readable by machines as well as people.

### Fixed
- **The publication time given to search engines is no longer an hour or two late.** They now get the day, the same one the page shows.
- **The EPK page is no longer in the sitemap**, since it asks not to be indexed.
- **Saving a post at the same moment as someone else no longer loses the edit.** When the database had to retry the save, it reported success without saving the title, intro or settings.

## [Unreleased] — 2026-11-25 (fans sign in with Google or Facebook)

### Added
- **Fans can sign in with Google or Facebook**, under a news post and on the fan account page. The buttons only appear once the band has put the Google or Facebook keys in the server's settings; until then nothing changes, and passwords and email links work as before. See `docs/deployment.md` for the setup.
- **The account page lists which of Google and Facebook are connected** to a fan's account, and shows a plain message when a sign-in is cancelled or fails.
- **The privacy page explains what we keep** when someone signs in this way, and what we use it for: their email address and an account id, never their name, photo or friends. It is also the page Facebook asks for as the place to request account removal.

### Changed
- **A fan's first sign-in with Facebook asks them to open one emailed link** to confirm it is them; every later sign-in is instant. The same applies to Google for any address Google does not run itself (anything other than Gmail or a Google Workspace domain). The link has to be opened in the same browser.
- **The fan account page has been given a proper layout.** Its fields had no borders, its buttons looked like plain text and nothing kept the page off the edge of the screen.

## [Unreleased] — 2026-11-24 (one address per page for search engines)

### Fixed
- **Search engines are no longer offered every English page twice.** The old addresses without a language (`/posts/2`, `/concerts/…`, `/about` and the rest) each claimed to be the main address of a page that also lives under `/en/`. They now point to the `/en/` page. Old links still work.
- **The sitemap lists only the pages under `/en/` and `/pl/`.** It also listed the old addresses, including ones that only redirect to the not-found page because their section is switched off.

## [Unreleased] — 2026-11-24 (fans sign in with a password and stay signed in)

### Added
- **Fans can sign in with an email and a password**, under a news post and on the fan account page. Wrong details always get the same answer, whether or not the address has an account, and ten wrong tries in 15 minutes pause sign-in for that address.
- **Fans can create an account with an email and a password.** The account is activated by the emailed link, and the password only takes effect when the link is opened in the same browser the fan registered in. Opened elsewhere, the fan is signed in but has no password yet and can set one on the account page.
- **Fans can set or change their password on the account page.** Changing it signs the fan out everywhere else and sends them an email saying it happened. Right after opening the emailed link, the current password is not asked for, so a forgotten password is recovered the same way.

### Changed
- **Fans stay signed in for 180 days of use**, instead of 30 days from the link. Fans signed in before this update stay signed in.
- **The emailed sign-in link still works** and is the way back in after a forgotten password.
- **The default sign-in prompt under news posts has new wording.** A band that wrote its own prompt in Website modules may want to update it to mention passwords.

### Fixed
- **A fan only sees orders and tickets for exactly their own address.** An address that differed only by an accent or an invisible character counted as the same one.
- **Transferring a ticket works whatever capitals the buyer typed at checkout.** It used to be refused when they differed from the address the fan signed in with.

## [Unreleased] — 2026-11-23 (every band member has an instrument or a role)

### Changed
- **A band member now needs at least one instrument or a role.** A main instrument counts on its own. Saving a member with neither is refused, with the message shown under the instruments, in both the Band Members form and My Profile. An existing member who has neither has to be given one on their next save, since both forms always send instruments and role; none of the band's current members are affected.

### Fixed
- **Updating a member without sending their instruments or social links no longer removes them.** Any update that left either list out of the request cleared it. The admin forms always send both, so this only hit other callers of the API.

## [Unreleased] — 2026-11-20 (more space between news posts)

### Changed
- **The News page has more space between rows of posts**, so stacked cards no longer run together. The space between cards side by side is unchanged.

## [Unreleased] — 2026-11-20 (musicians can save My Profile)

### Fixed
- **Musicians can save My Profile again.** The form required a login email that is only ever sent to admins, so the field stayed empty and the browser blocked the save with no message. The field is gone from this page.
- **Choosing a new photo on My Profile no longer deletes the current one.** The upload is admin-only, so the file never arrived, the old photo was cleared anyway, and the page still said *Profile updated*. The server now ignores a photo sent by a musician as well, so a browser still holding the old page cannot clear it either.

### Changed
- **My Profile now shows only what a musician can change.** Current/ex-member status, the joined and quit dates, the photo and *+ New instrument* are gone from it, because the server ignored or refused them, so edits looked saved and were not. The Cancel button is gone too, as it did nothing on this page. An admin still changes all of these under Band Members, including a member's photo.

## [Unreleased] — 2026-11-20 (link videos to a news post; preview a draft)

### Added
- **Preview a draft post** before publishing it. A draft has a *Podgląd / Preview* link in the posts list and in the post form; it opens the post exactly as visitors will see it, in a new tab, with a banner saying it is not published yet. Only someone with the link can open it, and search engines are told to ignore it.
- The preview shows the last saved version once the site has rebuilt. The form says when your latest changes are not in it yet: unsaved changes, a rebuild in progress, or (with automatic rebuild off) saved changes waiting for a rebuild. Rebuilding the site also publishes any other changes that are waiting.
- **Link videos to a news post** from *Link to… → Videos* in the post form. Tick any videos from the library; they appear under a *Videos* heading at the end of the article, in the order you ticked them. The heading is editable in *Website modules → News*.
- A video you also placed in the text with a *Reference → Video* block shows only there, never a second time at the end.

### Fixed
- Saving a video on the *Videos* page no longer drops its links to posts or photo albums, which that form has no picker for.

## [Unreleased] — 2026-11-20 (edit newsletter subscribers; superadmins only)

### Added
- **Edit a newsletter subscriber** in *Content -> Newsletter*: the pencil on a row lets you fix the email address or the name. Enter saves, Esc cancels.
- **Changing the address asks again.** A new email address has never agreed to anything, so the subscriber goes back to *Pending* and gets a fresh confirmation email; the page warns you before you save. Links mailed to the old address (confirm and unsubscribe) stop working. Changing only the name, or only the capital letters, sends nothing and keeps them *Confirmed*.
- If the confirmation email cannot be sent, the change is still saved and the page tells you the subscriber stays *Pending*.

### Changed
- **The newsletter is now for superadmins only**: seeing the list, exporting it, editing and removing. It is everyone's email address. Other admins no longer see *Newsletter* in the menu, and the page explains why if they open it directly.
- The admin menu now notices a superadmin switch changed on the *Users* page without signing out and in again.

### Before relying on it
- Every admin who existed when superadmins were introduced *is* one. To keep the newsletter to fewer people, switch *Superadmin* off for the others on the *Users* page.

## [Unreleased] — 2026-11-19 (a welcome screen for first-time visitors)

### Added
- **A welcome screen for first-time visitors.** It greets a new visitor with what is coming up: your next gigs, the latest news, the newsletter sign-up and the fan account, in whichever mix you choose. It is switched off until you turn it on.
- **Settings in *Website modules -> Welcome screen*.** Choose which blocks appear and in what order, how many upcoming gigs it lists, and how often a visitor sees it: again every N days, or only once per visitor. A *near a gig* option offers visitors the gigs close to where they are (you pick the radius, and whether visitors far from every gig get the screen without gigs or no screen at all). *Show to everyone now* brings the screen back once for every visitor who has already seen it, for example after a big announcement.
- Polish and English wording for the whole screen, editable like the rest of the page copy.

### Changed
- **The cookie notice is now a centred card** with two equal buttons, *Allow* and *No thanks*. On pages where a big card would get in the way (privacy, the tech rider and similar) it is a slim strip instead.
- Friendlier default wording on the notice.

### Before switching it on
- Review the wording in *Website modules -> Welcome screen*.
- For *near a gig*, create a free MaxMind account and set `MAXMIND_ACCOUNT_ID` and `MAXMIND_LICENSE_KEY` on the server (see `docs/deployment.md`). Without them the option does nothing and everyone gets the ordinary screen.
- Check the new paragraph in the privacy policy suits you.

## [Unreleased] — 2026-11-19 (Google Analytics finally counts visits)

### Fixed
- **Google Analytics recorded nothing, for anyone, since it was added in September.** A visitor who accepted cookies had the Google tag loaded and then switched off again by the site itself on every page, so no visit was ever sent. Visits from people who accept cookies are now counted. Nothing changes for a visitor who rejects cookies or has not chosen: no tag is loaded and nothing is sent.

## [Unreleased] — 2026-11-18 (comments on news, for signed-in fans)

### Added
- **Fans can comment under a news post.** Only a signed-in fan can comment. Signing in uses the fan account that tickets and orders already use: the fan types an email, gets a link, and the link brings them back to the post they were reading. No password.
- **A comment is on the site as soon as it is posted**, in one flat list, oldest first. It is plain text of up to 2000 characters. A fan can delete their own comments.
- **Fans choose the name shown with their comments** the first time they comment, and can change it later. The email address is never shown. A fan cannot use the band's own name.
- **A *Comments* page in the admin** (under *Content*, admins only) lists every comment with its post, author and email. A comment can be hidden or deleted, and a fan can be blocked: a blocked fan cannot comment, and none of their comments are shown. All of this takes effect at once, with no site rebuild.
- **An email to the superadmins about new comments**, with the text and a link to the Comments page. It is sent two minutes after the first new comment on a post and gathers everything posted on that post in the meantime, so a burst of comments is one email, not many.
- **A limit on how much one fan can post**, set on the Comments page: *one fan may post at most N comments in M minutes* (5 in 10 to start with). A fan who reaches it is told how long to wait.
- **An *Allow comments* switch on every post**, on by default. Switching it off takes the comments block off that post at the next site rebuild, and closes commenting on it straight away.
- New page-copy strings for the comments block (*Website modules → News → Comments*) and a *Comments and fan accounts* paragraph in the privacy policy. Check the policy wording suits you before promoting the feature.

## [Unreleased] — 2026-11-16 (one video library: official and fan videos)

### Changed
- **Music videos and clips are now one admin page, *Videos*.** Every video about the band lives there, whatever site it is on: music videos, live sets, backstage footage, interviews. Each one can still be attached to the shows, releases and merch it belongs with, and to the band members in it. All existing music videos moved in automatically, keeping their links from news posts, merch items and member pages. The old *Music videos* address opens the new page.
- **The public Videos page shows the whole library in one list**, newest first, not just music videos. The Music page still shows only the music videos.
- **A member's page shows all their videos in one section**, music videos included.

### Added
- **Mark a video as *Official* or *Fan video*.** A fan video carries a *Fan video* label on the site and a *Filmed by …* credit that links to the channel that posted it. Both texts can be edited in *Website modules → Site*.
- **The video form can fill itself in.** *Retrieve* reads the title, channel and thumbnail from YouTube, Vimeo or TikTok. It fills only empty fields and never overwrites what you typed.
- **The Videos page in the admin shows a thumbnail, who made each video and its YouTube views**, can be filtered to official or fan videos, and keeps the *Sync YouTube views* button. View sync now covers every YouTube video in the library, fan videos included.
- A *Music video* category beside *Live*, *Studio*, *Backstage*, *Interview* and *Other*.

### Removed
- **The *Music videos* section of the merch item form.** Videos are linked to merch from the video's own form now, and the links the old section held moved there. They now also show on the merch item's page.

## [Unreleased] — 2026-11-16 (a page for every photo album, linked from news, shows, releases and merch)

### Added
- **Every photo album has its own page**, at `/en/photos/<album>` (under the Gallery's own URL in each language). It shows the album's title, date, place and description and a grid of its photos; clicking a photo opens the same full-screen viewer as before. Only a published album with at least one photo gets a page, the same albums the Gallery lists.
- **Albums can be linked from news posts, shows, releases and merch items.** Their admin forms have a *Photo albums* section under *Link to…*: tick any number of albums, or create one in place. The public page then shows a *Photos* block of album cards leading to each album's page. An album nobody can see yet (a draft, or one with no photos) carries a *not on site* badge in that list.
- **An album page lists what links to it** under *See also*: the posts, shows, releases and merch items, each only when its own page is built.
- New page-copy strings on the Gallery module for all of the above (*All albums*, *See also*, the *Photos* heading on other pages, and the screen-reader label for each photo).

### Changed
- **On the Gallery page, an album card opens the album's page** instead of opening the viewer on the spot.
- **A gallery reference block inside an article links to that album's page** rather than to the Gallery page. A block pointing at a draft album shows as plain text until the album is published.
- **An album's *Concert* field also links it from that concert**, so the concert's *Photo albums* section opens with it ticked, added after any albums already arranged there. Changing the field moves the link to the new concert. Existing albums were linked the same way when this shipped. Unticking it on the concert sticks until someone picks that concert on the album again.

## [Unreleased] — 2026-11-04 (news tag rows slide all the way, more E2E races)

### Fixed
- **On the news list, a card's tag row now slides all the way to its last tag on hover.** The distance was measured once, when the list loaded, and again only when the whole list changed size. Tags that widened after that, for example when the tags' font arrived late, never changed the list's size, so the row stopped short and the last tag stayed hidden. Each tag row is now re-measured whenever its own width changes.
- **Every concert page in one build now agrees on which concerts exist.** Each page fetched the concert list again while it rendered, so a concert created or deleted mid-build appeared in *more shows* and prev/next on some pages and not others, and could be linked from a page although its own page was never built. The list is now fetched once per language for the whole build, the way band members already are.
- **The concert page's *more shows* spec no longer fails when a parallel spec adds or deletes a concert after its rebuild.** It took its concert list from the live API, so it could open a page that was never built (a 404 with no cards). It now takes the set from the built sitemap and uses the API only for those concerts' dates and names.
- **E2E specs no longer time out while waiting for a site rebuild.** The rebuild helper waits up to 180 seconds, but four specs called it from setup or cleanup steps that kept Playwright's default 30-second limit, so a queued rebuild failed the step and skipped every test after it. The helper now extends the calling step's limit by its own wait, so no caller has to remember to.

## [Unreleased] — 2026-11-04 (Not now and Wrong in the assistant's inbox)

### Added
- **A finding can be put off with *Not now*.** Pick 1, 3 or 6 months; it leaves the inbox and comes back as new on its own when the time is up. Snoozed findings wait under *Show → Not now*, each with the date it returns, and *Restore* brings one back early. They are left out of the dashboard widget and the Monday digest until then, and the first digest after they return includes them again.
- ***Wrong* can block a whole site.** Marking a finding as wrong hides it for good, as Dismiss did. A checkbox can also block where it came from: a website (and its subdomains), or on Instagram, Facebook, Reddit, TikTok, SoundCloud, X and YouTube the account or channel, never the whole platform. The crawler then adds nothing new from there, and what else from there was still in the inbox or snoozed is dismissed with it. Blocked sites are listed under the inbox, with *Unblock*.

### Changed
- **The inbox's *Show dismissed* checkbox is now a *Show* menu**: New, Not now or Dismissed.

### Fixed
- **The *Save as…* menu on the last finding is no longer cut off** by the list's frame.


## [Unreleased] — 2026-11-04 (public build survives a mid-build delete)

### Fixed
- **Deleting a concert, post, release or merch item while the public site was rebuilding no longer fails the whole rebuild.** Each detail page used to fetch its record again after the build had listed it. A record deleted in between returned 404 there, and the all-or-nothing build published nothing at all. Pages are now built from the record fetched with the list. A record deleted in that moment is left out of that build and drops away on the next one.
- **Two public E2E specs no longer fail when a parallel spec changes data between site rebuilds.** Each compared the built site with the live API, which other specs change at the same time. The About timeline spec counted the API's members; it now checks the timeline against the same page's member cards and former-member pills, built from the same data. The article back-link spec opened the API's newest post, which may not be built yet; it now opens a post linked from the built News page.

## [Unreleased] — 2026-11-04 (our band highlighted on show pages)

### Changed
- **With *Show line-up roles* off, a show page highlights our band.** The line-up used to highlight no one in that case. It now gives our band the black headliner row wherever it sits in the running order. With the roles on nothing changes: the top-billed act is highlighted, even when that is a guest.
- **The stage-time rule lives in one place, `@bandms/concert-core`.** The admin's *On stage* column and the show page's *On stage* fact now ask the same function which time is ours and whether it falls back to the show's start, so the two cannot drift.

## [Unreleased] — 2026-11-04 (stage time in the admin concerts list)

### Added
- **The admin concerts list has an *On stage* column** showing our own stage time. When it is not set, the cell says *not set* (hover explains that the show page uses the start time until then), so gigs that still need a time stand out without opening each one.

### Changed
- **A news article ends with *Back to all news*.** The link used to sit straight under the article, above the previous/next posts. It is now the last thing before the footer, below previous/next and *More from the blog*, on the same dark background, so it reads as the way out once you have finished.

## [Unreleased] — 2026-11-03 (our stage time, running-order numbers, shows page order)

### Added
- **Our band's line-up row has its own stage time.** In the concert form our row now takes a time like every guest row, separate from the show's start time. When we headline, the show starts with the opener (say 19:00) and we play later (23:00): the page used to print the start time against our band, or nothing when no start time was set. Left empty, the row still uses the start time, so existing shows are unchanged. Everything labelled *On stage* now uses the same time: the show page's facts strip, the concert card on a news post, and the gig list on the home page.

### Changed
- **Line-up numbers follow the running order.** The list is in billing order, headliner on top, and the headliner plays last. It used to be numbered 01 and is now numbered highest. The opening act is 01.
- **The shows page leads with upcoming gigs.** The order is now hero, upcoming gigs, map, then the archive of past shows. The map used to come before the upcoming list.

## [Unreleased] — 2026-11-03 (headliner/support labels are optional)

### Added
- **Each concert can hide the "Headliner" and "Support" labels.** A new switch under the line-up in the concert form, *Show billing roles under each act*, is on by default, so every existing show stays as it was. Switch it off for a festival slot or a split bill: the line-up keeps its running order and stage times, the labels disappear, and the first act is no longer highlighted as the headliner. This applies to the show page and to the concert card on a news post.

### Fixed
- **Five E2E specs no longer borrow "the first venue" for their test concerts.** That venue was often another spec's temporary one, and when that spec cleaned up, deleting it also deleted their concert mid-run. Each spec now creates and removes its own venue.

## [Unreleased] — 2026-11-03 (show page layout, rebuilds in the activity log)

### Added
- **Website rebuilds appear in the activity log** as *Rebuilt*, with who pressed the button, which sections were rebuilt, and every edit made since the previous rebuild (the newest 200, with the full count). With automatic rebuilds on, the rebuild shows once inside the save that started it, however many sections that save touched. The log's *Action* filter can show rebuilds alone, automatic ones included.

### Changed
- **On a show page, the line-up and the venue sit side by side**, half the width each, right under the show's description. On a phone they stack.
- **The venue's notes are printed once**, at the top of the venue card. The *Getting there* column beside the map, which repeated them, is gone, and with it its two texts in *Website modules → Concerts*.

## [Unreleased] — 2026-10-31 (assistant crawler: three loose ends)

### Changed
- **The Assistant page's status bar loads faster**: it reads every source's runs and remaining limits in a few database queries instead of about thirty.
- **An RSS feed address that serves something huge is stopped while it downloads** (2 MB), instead of after the server has taken the whole thing in.
- The setlists page and the crawler now share one setlist.fm connection, so a change on setlist.fm's side is fixed in one place.

## [Unreleased] — 2026-10-31 (admin assistant: the crawler, slice 4 — the Monday digest)

### Added
- **A Monday morning email** (08:00, Warsaw time) with what the assistant found that week: the ten best leads grouped by country, every mention of the band, and the five best news items, each with its one-line summary and a link — plus a button into the inbox. Only findings the assistant scored as worth a look (50 or more) are included. If nothing new turned up, no email is sent.
- It goes to the addresses in *Crawler settings → Weekly digest goes to*; with none set, to every superadmin.

## [Unreleased] — 2026-10-31 (admin assistant: the crawler, slice 3)

### Added
- **The assistant now reads what it found.** Every night after the crawl, a small, cheap model scores each new finding 0–100 for how useful it is to the band and writes a one-line summary in the band's first language. Pages found twice, and venues, bands or contacts you already have, are marked instead of being sent to the model.
- **Save as…** on every lead in the inbox: opens the usual venue, band (also promoter or festival) or contact form, already filled in with the name, country, website and any email or profiles the assistant found. A name you already have shows the form's usual error, and nothing else changes.
- **Venues and bands get country and website fields; bands get a kind** (band, promoter, festival).
- **An Assistant box on the dashboard**: new leads, mentions and news, when the crawler last ran, and whether a source is failing.

## [Unreleased] — 2026-10-31 (admin assistant: the crawler, slice 2)

### Added
- **Five more places the crawler looks**: venues where *bands like yours* played in the last two years (setlist.fm — pick the bands in Crawler settings), live-music venues and ska bars in your cities (Google Places), your RSS feeds, posts that tag the band on its own Facebook Page and Instagram, and the ska, reggae and punk subreddits (off by default — Reddit blocks many servers). Each runs only when its key is set.
- **Run now** on the Assistant page, beside each source's last run and what is left of today's limit. A source that fails three runs in a row gets a red banner, and its error (for example an expired Facebook token) is shown on the page and in Crawler settings.

## [Unreleased] — 2026-10-31 (crawler: keep API keys out of errors)

### Security
- **The crawler no longer leaks its Google/YouTube API key.** The key was sent in the request URL, and a timeout or connection error quotes that URL — so the key was written to the server log and shown to admins in the Assistant run status. Keys now travel in a header, and every crawl error is scrubbed of credentials before it is logged or stored. **If a crawl has failed since the crawler shipped, rotate `GOOGLE_API_KEY` and `YOUTUBE_API_KEY`.**

## [Unreleased] — 2026-10-30 (activity log, one account per member, line-up timeline)

### Added
- **Activity log** (*More → Activity log*, admins only): every addition, edit and deletion — of any record, including ones added to the app later — with who did it, when, through which screen, and the old → new value of each field. Filter by type, person, action, date range or text; a record's **History** button (and a shareable URL, `?subject_type=Post&subject_id=12`) narrows the log to that one record. Passwords and tokens are never stored, only that they changed. Background jobs are listed as *System*. What visitors do on the public site (a sign-up, an order) is not logged, and for subscribers, fans, orders and tickets only the names of the changed fields are kept, never the personal details themselves.
- **Line-up timeline on the About page**, drawn like a Wikipedia band article: a bar per member coloured by instrument, thin stripes for what else they play, a year grid, and a line at each album (solid) and EP (dashed). It needs join dates on members, or a formation year. Shown under the line-up; switch it off in *Website modules → About → Line-up timeline*. Its wording is editable there too.

### Fixed
- **A band member can no longer be given two user accounts.** In the Users form a member who already has one is greyed out with the account's name; the API refuses it too.

## [Unreleased] — 2026-10-30 (admin assistant: the crawler, slice 1)

### Added
- **An Assistant inbox** (*More → Assistant*): every night at 03:00 the crawler searches Google and YouTube for mentions of the band, ska news and leads — venues, promoters, festivals, bands — in each country you pick, in that country's language. The inbox groups them by kind (Leads, Mentions, News) and country, with counts; open a result or dismiss it (dismissed ones can be restored). A bar on top shows each source's last run, including when it hit its daily limit.
- **Crawler settings** (superadmins only): search phrases, countries and their cities, each source on or off with its daily query cap (held to the provider's free tier, so a typo cannot open a bill), RSS feeds and the weekly digest's recipients. A source with no API key on the server says so.
- **Venues and bands carry a country** (and venues a website; bands a kind — band, promoter or festival), ready for *Save as…* in a later slice.
- New keys, all optional: `GOOGLE_API_KEY`, `GOOGLE_CSE_ID`, `YOUTUBE_API_KEY` now; `SETLISTFM_API_KEY`, `FACEBOOK_PAGE_ID`, `FACEBOOK_PAGE_ACCESS_TOKEN`, `INSTAGRAM_USER_ID`, `REDDIT_*` for the sources arriving next. The backend container now also runs Laravel's scheduler.

## [Unreleased] — 2026-10-30 (Enhance: keep your headings, page-copy examples)

### Fixed
- **Enhance no longer drops a heading line you wrote** when the model rewords it ("Support acts:" → "Supporting acts:"), nor a label line like "Line-up:" or "Bilety:". Only a line that reads as the model talking ("Here is a punchier version:", "Oto poprawiona wersja:") is removed.
- **Enhance on page copy (Website Modules) now writes like you**: it is shown your other copy paragraphs — the same page first, then the rest — instead of looking for the same field on other pages, which rarely exists. Short labels and the privacy policy are skipped.

## [Unreleased] — 2026-10-30 (admin assistant: per-user access, superadmins)

### Added
- **Superadmins decide who may use Translate and Enhance**: the Users page gains an *Assistant* column with three switches per user — Translate, Enhance, Superadmin. Only a superadmin can flip them (a regular admin sees them read-only); a superadmin always has both features and can make another user superadmin. There is always at least one superadmin — the last one can be neither demoted nor deleted.
- **Enforced on the server**: a user without the permission never sees the ↔ or ✦ buttons, and the translate/rewrite endpoints refuse them with a 403 even if called directly, so tokens are spent only by people you enabled.

### Changed
- **Every current admin became a superadmin; everyone else starts with Translate and Enhance off.** Switch them on per person on the Users page.

## [Unreleased] — 2026-10-30 (admin assistant: Enhance menu, phase 2)

### Added
- **An Enhance menu on every description, intro, bio, FAQ answer, page-copy paragraph and text block** — a ✦ button beside Translate on any text row that has something in it, offering *Fix the flow*, *Punchier*, *Shorter*, *Longer* and *Press release*. The rewrite keeps the language and every fact (names, dates, times, places, prices, links) and sounds like the band: the model is shown a few of your own recent texts of the same field. The row is replaced and an **Undo** chip stays until you edit the row or press it; a result longer than the field allows is refused rather than cut. Powered by Claude through a swappable provider (`App\Assistant\Text`); switched on with `ASSISTANT_TEXT_MODEL_DRIVER=anthropic` + `ANTHROPIC_API_KEY`. Unset, no menu is rendered. The default model is `claude-opus-5-5` (`ASSISTANT_TEXT_MODEL`); `ASSISTANT_TRIAGE_MODEL` (`claude-haiku-5-5`) is reserved for the crawler.
- **Design and plans for phases 2–3** of the assistant (`docs/superpowers/specs/2026-10-30-*`): this menu, and the nightly crawler for mentions, ska news and venue/promoter leads worldwide.

## [Unreleased] — 2026-10-30 (news: highlighted post, Show more from the server)

### Added
- **Pick the post on top of the News page**: a ★ column in the admin's posts list pins a post there. Only one post can be pinned, so pinning another moves the pin. A draft's ★ is disabled, and the API refuses it with a 422. Unpublishing the pinned post gives up its place. With nothing pinned, the newest post is on top, as before. The pinned post **stays on top whatever a visitor filters or searches**, and the grid below never repeats it. It still does not count toward Items per page. New endpoints: `PUT /api/posts/{post}/highlight` (admin/publisher) and `GET /api/posts/featured`. A pin marks `posts` dirty, so it reaches the public site on the next rebuild.

### Changed
- **News "Show more" fetches the next posts from the server.** The page used to carry every post and only reveal hidden ones, which stops scaling as the band writes more. Now only the first batch (Items per page) is baked into the page. Each click asks `GET /api/posts?limit=…` for the posts after the last one shown. Batches follow a cursor, not a page number, so a post published after the last rebuild cannot make a card appear twice or never. Tag filters and search also ask the server; search now covers the intro as well as the title and article text. It ignores case and reads only the page language's text: a plain `LIKE` on MySQL's JSON columns had been case-sensitive and matched the JSON keys, so *tour* missed *Summer Tour* and *en* matched every post. `%` and `_` are literal, and searches are rate-limited to 60 a minute per visitor. Plain list reads, which the site build makes, are not limited. Posts created or published after the last build are left out of fetched batches until the next rebuild, because their article pages don't exist yet. If a filter request fails, the grid empties instead of leaving the previous list under the new filter, and the button offers *Try again*. While a tag or search loads, the old cards fade out and the button hides, so the old list can't pass for the answer. Going back to *All* restores the baked first batch without a request. The button shows *Loading…* while it waits. If a fetch fails, a message says so and the same button tries again. All four strings are editable site-wide copy (`showMoreLoading`, `showMoreError`, `listLoadError`, `tryAgain`, Website Modules → Site-wide → Lists). *Default* Items per page still bakes every post. Older posts no longer appear in the News page's HTML, but they stay linked from the sitemap and their own article pages.

## [Unreleased] — 2026-10-30 (admin assistant: translate button on every form)

### Added
- **The Translate button reaches every translated field**: posts (title, intro and every text, image and link block), releases (title, description), tags, clips, instruments, FAQ questions and answers, every page-copy field and the custom name in Website Modules, and the four band bios (one row per language tab, filling from the other language). *Translate empty fields* sits on releases, FAQs and each Website Modules copy group.

### Changed
- **One component for every translated input** — `TranslatedField` replaces the per-form rows, so the content-language `required` rule, per-language errors and the Translate button behave the same everywhere. Small visible side effects: the FAQ editor's and Website Modules' inputs now wear the shared field styling; a per-language error prints below the field's rows rather than under its own row; each band-bio tab shows its language badge beside the editor; and switching a bio's language tab resets the rich editor's undo history, as the editor is re-created per language.
- **A translation that arrives late no longer lands in the wrong place**: if the source text changed while a request ran — a post block reordered, a record reloaded — the reply is dropped, the same way it already was when the band had typed into the target.

## [Unreleased] — 2026-10-30 (admin assistant: translate button, phase 1)

### Added
- **A Translate button on translated fields** — first on the concert form's name and description. Each language row gains a ↔ button that fills it from the first *filled* language in the band's content order (so an English-only legacy concert gets a Polish button too); an empty row fills on one click, a filled one needs a second click within 3 s so nothing the band typed is overwritten by accident. *Translate empty fields* next to the name fills every empty language on the form at once and never touches a filled one. Powered by DeepL through a swappable provider layer (`App\Assistant\Translation`); switched on with `ASSISTANT_TRANSLATOR=deepl` + `DEEPL_API_KEY` in the backend's environment. Unset, no button is rendered anywhere. Translations are cached by text for 30 days, so repeats cost no quota.
- **`TranslatedField`**, one component for every translated input/textarea/rich-text field, replacing the hand-rolled per-form rows — the concert form is the first to move; the other forms follow in the next PRs.

### Fixed
- **Slug regenerate on every language**: merch items and photo albums have one untranslated name, and only the default language's slug row offered the ↻ button — the other row had to be typed by hand. Every row offers it now.

## [Unreleased] — 2026-10-30 (public lists: items per page, equal news card widths)

### Added
- **Website Modules → Items per page now works on every list page**: News, Shows (the upcoming list and the past-shows archive, each on its own), Photos (albums), Videos, Press (the coverage list; featured pieces are curated, so always shown) and Merch. A list shows that many entries, and a **Show more** button below it reveals the next batch. Changing a filter (a news tag or search, an archive year, a photo category) starts again from the first batch. *Default* still shows everything. The setting had been saved and served for months without any public page reading it. On News the featured post is extra, so 6, 9 or 12 fill whole rows of the three-column grid. Every entry is still in the page's HTML, only hidden, so crawlers and visitors without JavaScript keep a link to each one. The button's wording is one editable string for the whole site (`showMore`, Website Modules → Site-wide → Lists).

### Fixed
- **Every card in the news grid is the same width again**: the grid's `1fr` columns are `minmax(auto, 1fr)`, so a card whose tags would not fit on one line set its column's minimum width and came out wider than its neighbours. The columns are now `minmax(0, 1fr)` (the featured post's split too), so the card stays put and the tag row overflows instead: the first tags show, the rest fade out at the edge and slide into view while the card is hovered or focused. That hover-scroll already existed, but it never engaged, because a widened row never overflowed.

## [Unreleased] — 2026-10-29 (admin: survive a deploy under an open tab)

### Fixed
- **An admin page left open across a deploy no longer goes blank on the next click**: every deploy replaces the hashed route chunks under `/assets/`, so a tab loaded before it asked for files that no longer exist — opening Pictures failed with *"Failed to fetch dynamically imported module: …/PhotosAdminView-DD2It20X.js"* and rendered nothing. The router now catches that error and loads the clicked page for real, which fetches the current `index.html` and its chunk names; a lazy form outside a navigation (the quick-add modals) reloads the page it is on, via Vite's `vite:preloadError`. One automatic reload per 10 s (kept in `sessionStorage`), so a chunk that is genuinely missing cannot reload the page forever — that case, and any other failed navigation, is logged to the console.

## [Unreleased] — 2026-10-29 (concert form: guest band play times save)

### Fixed
- **A gig with a timed guest band can be saved again**: the concert form loaded a guest band's play time with seconds (`21:00:00`, as MySQL returns it) and sent it back that way, so any edit of such a gig — reordering the lineup, changing its date — failed with *"The bands.0.play_time field must match the format H:i."* The API now accepts `HH:mm:ss` as well as `HH:mm` on all four concert times (doors, sound check, start, a band's play time), so anything that reads a concert can save it back; the form also trims every time to `HH:mm` on load, and the admin concert list shows them without seconds.
- **Opening a gig no longer marks it as edited**: the lineup's own-band row took the untrimmed start time and a watcher then rewrote it, so every opened gig enabled *Update* and asked *Discard changes?* on close without anything being touched.
- **The member page E2E specs run against a production copy again.** They predated #216's *Member pages* switch, and production has it off, so each one seeded a member and waited for a page that is never built. A new `member-pages-on` Playwright project now switches it on for the run (recording whether it did) and its teardown, `member-pages-off`, puts it back and rebuilds; every spec that needs a built member page — the eight `member-<section>` specs included — runs behind it in `member-pages-readers`. `about-section-visibility.spec.ts` now also checks the admin half of the band-wide switch: with it off, a member's *Public page* tab shows the "switched off for the band" notice and withdraws the QR code, which nothing had asserted. No product change.

## [Unreleased] — 2026-10-29 (concert page: named prev/next, upcoming shows first)

### Changed
- **Previous / Next on a show page name the gig**: each button prints the neighbouring show's name (its venue when it has none) over its date and city, instead of the fixed word "Show". The *Prev/next: "Show" caption* copy field is retired (`navShow`).
- **A show page's cards lead with upcoming shows**: whenever any other show is still ahead, the cards list the next three, soonest first, under *Upcoming shows* (a new editable string, Website Modules → Shows → Show page; an upcoming show's own page keeps *More upcoming shows*). Only when nothing is ahead does it fall back to the three most recently played, as *More past shows*. The cards now share the row equally: three take a third each, two take half, one runs the full width; phones still stack them.

### Removed
- **The "All shows" back button under a show page.** The header nav still leads to the list. Its copy field (`allShows`) is retired; a saved override stays in the database, unread.

### Fixed
- **A member deleted during a public-site rebuild no longer fails the whole build**: the member route listed members and each member page fetched them again, so a member removed in between was listed and then missing, and the page threw on `first_name`. Seen when an E2E teardown raced its own rebuild. The member list is now fetched once per locale per build, like the band profile.

## [Unreleased] — 2026-10-29 (member pages are optional)

### Added
- **Member pages can be switched off for the whole band**: *Member pages* under *Section visibility* in `/admin/website-modules` → About. On (the default, so every existing page and printed QR code keeps working), each member's card in the line-up links straight to their own page. Off, no member page is built and every card opens the details window instead. Stored as `member_pages` in the About module's visibility bag.
- **A member can hide their own page**: *Own page on the website* in the band member form, which members also reach from *My profile*. Only consulted while the band's switch is on. Stored as `band_members.public_page` (default true). The member's *Public page* tab says which of the two is hiding the page, and withdraws the QR code rather than offer one that prints a 404.

### Changed
- **A member card with a page is now a link to it** rather than a button opening a window with a "Full page" link inside. That link and its editable copy (*About → Member page → "Full page" link*) are gone; the `memberPage` copy key is retired and must not be reused.
- **The public favicon files are named `skanking-storks-favicon.ico`/`.svg`**, no longer the generic `favicon.*`. `/favicon.ico`, which browsers request on their own, is still answered by nginx from the renamed file, and both icons now carry a one-day cache instead of the static-asset block's year of `immutable`.

## [Unreleased] — 2026-10-27 (per-page content width)

### Added
- **Each page's content width is a setting**: *Content width — Full width / Limited width* in `/admin/website-modules`, on every routed page plus the homepage (not Privacy, the tech rider or the footer/site rows). *Limited* caps the content at the shared 1200px measure and centres it; section backgrounds still run edge to edge either way. Show, release, member and shop item pages follow their section; news articles keep their own 760px reading column. Stored as `website_modules.content_width` (`full` | `limited`, default `full`, as the design is full width) and served as `module_config.<key>.content_width`. Changes reach the public site on the next rebuild.

### Changed
- **Every section now lines up on one content edge**: Contact and the homepage ran their content to the gutters while News, Shows and About were capped by hardcoded 1200px widths, and most other sections were uncapped. All of them now go through one `.page-content` utility that reads the page's setting, and the hardcoded caps are gone. The migration (and the seeder, for a fresh database) sets *Limited* on Home, Contact, News, Shows, About and Shop, so no page goes from capped to edge-to-edge; Shop moves from its own 1280px cap to the shared 1200px one.

## [Unreleased] — 2026-10-27 (create related records from inside a form)

### Added
- **The relations panel's sections can create what they link**: *+ New band member / concert / release / shop item / tour / post / press coverage / photo album / music video* inside the matching section on the clip, post, press coverage and shop item forms, opening that record's own admin form over the host; the new record is listed and ticked on return, and every section now shows even while empty. A photo album is created with its photos, the way the Photos page does it. The post reference block offers the same for every target but the clip, which has its own *Add a new clip…*.
- **A tag can be created from inside any form that picks tags**: *+ New tag* beside the tag checkbox list on the concert, venue and album forms, and inside the relations panel's Tags section on posts, press coverage and shop items (that section is now offered even while no tags exist). The new tag is listed and ticked on return.
- **An instrument can be created from inside the band member form**: *+ New instrument* above the instrument cards opens the instrument form over the member; the new one becomes the member's main instrument (or an "also plays" when a main one is already chosen). The instrument block used to vanish entirely when no instruments existed; it now shows the button and a hint.
- **A contact person can be created from inside the band form**: *+ New contact* beside the contact picker opens the author form over the band; the new person is listed and ticked on save, and the band's name and other ticks are untouched. The *add one first* link that used to leave the modal is gone.
- **A post's reference block can create what it points at**: *+ New concert / release / press coverage / shop item* beside the item select opens that entity's own admin form over the post, and the block points at the new record the moment it is saved, before the list has refetched. Photo albums and music videos are not offered, because their create flows (a photo upload, a URL metadata fetch) live inline in their own pages.
- **A venue can be created from inside the concert form**: a *+ New venue* button beside the venue select opens the full venue form in a modal over the concert, and saving selects the new venue with everything already typed into the concert left as it was. Until now a missing venue meant closing the concert, adding the venue on its own page and starting over, and with no venues at all the *+ Add concert* button was disabled outright. It is enabled now; the notice stays and points at the in-form button.

### Fixed
- **Escape in a modal opened over another modal acts on the top one only**: every open modal listened for Escape on `window` and the outer one registered first, so the key pressed inside a nested modal would have asked to discard the outer form. `AdminModal` now keeps a shared stack of open instances (`src/utils/modalStack.ts`): only the topmost answers Escape, the ones beneath are `inert` so Tab cannot leave the nested modal, and each paints at the z-index of its depth. The discard guard already scoped itself through provide/inject and needed no change; `concerts.spec.ts` proves all of it.

## [Unreleased] — 2026-10-20 (tailwind scanner check, follow-up)

### Fixed
- **The scanner check's proof files are checked to exist**: an excluded file (the admin's canary spec, the public site's `slugs.test.ts`) that had moved would have passed forever while proving nothing; the check now fails naming the stale list, as it already did for a required file.
- **A `tailwindcss` bump on one side no longer blocks the deploy**: the core the stylesheet imports is the app's own copy and does not change which files are scanned, so a version that drifted from the plugin's is printed as a note instead of failing the image build. The plugin and the three packages it runs stay strict.
- Package lookup stops at the nearest `package.json`, so a stray manifest above the repo cannot break the guard; messages spell `@source` lines in the stylesheet's own quotes; the success line names the exact `not` globs (`none matching ../**/*.test.ts`) rather than claiming "none a test"; a `\\?\UNC\` network path normalises to `//server/share`; the failure advice is one shared text. Found by the third review round of #201, after its merge.

## [Unreleased] — 2026-10-20 (tailwind scanner check)

### Changed
- **Both stylesheet-source checks now ask Tailwind itself which files it reads**: the admin's and the public site's `check-css-sources.mjs` run Tailwind's own compiler and scanner (`@tailwindcss/node`, `@tailwindcss/oxide`, the packages the build runs) on the entry stylesheet and fail if any file it opens is outside `src/` (or `index.html` for the admin), if a spec or test is among them, if the canary spec (admin) or `src/lib/slugs.test.ts` (public site) is among them, or if `App.vue`/`main.ts`/`index.html` (admin) or `BaseLayout.astro`/`pages/index.astro` (public site) are missing from them. Until now the checks read the `@source` lines with this repo's own grammar and, for the admin only, looked for two known selector shapes in the built CSS; a `not` glob that Tailwind and this repo resolved differently, or a file type a new Tailwind release starts reading, could put a fixture back into the build in a shape neither saw. Proven by misspelling the `not` glob identically in the stylesheet and the expected list: the written configuration passes and the scan names the fixture. The scanner call lives in `packages/style-guards/src/tailwind-scan.mjs`, with its spec. The compiler and scanner are resolved from the plugin's own directory (`@tailwindcss/vite`, `@tailwindcss/postcss`), so they are the copies the build runs, and paths are compared as the disk knows them, so a project reached through `c:\projects` or a junction passes. No dependency changes. Nothing visible changes.

## [Unreleased] — 2026-10-19 (public stylesheet sources)

### Fixed
- **The public site’s stylesheet no longer carries the token lint’s own examples**: Tailwind read every file under `web/`, so `text-zinc-400`, `rounded-xl`, `bg-transparent` and `border-none` from the comments in `scripts/check-tokens.mjs` were emitted as rules no page uses. The site now names `src/` (minus its tests) as the only source, and a build check holds that configuration — the same fix the admin got in #199, on the same reader, which moves to `packages/style-guards` so both images carry it. Four dead rules gone, nothing added, nothing visible changes.

## [Unreleased] — 2026-10-19 (admin stylesheet sources)

### Fixed
- **Test fixtures and documentation examples no longer ship in the admin stylesheet**: Tailwind reads every file under `app/` for class names unless told otherwise, so a `[--radius-card:4px]` in a build-guard spec, a `bg-[#141414]` in another and the `bg-[#…]` example in `app/CLAUDE.md` were each emitted as a real (if unused) rule in production CSS. The admin now names `src/` minus its specs as the only source, and a new post-build check reads that configuration back, confirms Tailwind emitted utilities for `src/` at all (a mistyped source path fails silently on Tailwind’s side), and fails if a rule that no component could have produced appears in `dist/` again. Twenty-eight dead rules gone — every one checked against `src/` first — and nothing added; nothing visible changes.

## [Unreleased] — 2026-10-19 (card corner token)

### Changed
- **The admin card corner is one value, not 55 matching numbers**: every card, drop zone, modal panel and dashboard widget now reads the `--radius-card` token from `src/style.css` instead of writing `0.75rem` itself — 45 stylesheet declarations as `var(--radius-card)` and 10 Tailwind-styled cards as `rounded-card`. Nothing looks different. The build check that keeps cards on that corner now also rejects a card that writes the number (`0.75rem` or `rounded-xl`), so the corner cannot drift by a typo again, and it fails if the token is defined anywhere but the one place it belongs, or there more than once.

## [Unreleased] — 2026-10-15 (card corners)

### Fixed
- **Every admin card has the same rounded corner**: ticket types and the ticket form, photo tiles, upload previews, release and merch picture cards, the venue card on a concert, gear and rig items, setlist songs, the video details card, the press-release preview, release tracks, the door-check log, post content blocks, the related-items panel, hero-image tiles, page-copy groups, the band pool and lineup panels on a concert, the add-song panel in the setlist editor, the logo upload preview, and every image drop zone and its filled preview now use the 0.75rem corner DESIGN.md gives cards, like the dashboard widgets and tables already did. They had drifted to the smaller input and button corners. A build check now stops a card drifting again.

## [Unreleased] — 2026-10-14 (tags list language)

### Fixed
- **Tags show in the language the band writes first everywhere in the admin**: the tags list, the tag pickers on concerts, venues, photo uploads and related items, and the tag pills on photos, posts and press releases. This matches the FAQ list; before, tags always showed in English. Pickers are sorted by the name shown. A Polish-first band that renamed a tag in Polish could not see the new name in the list, or find it by searching for it. Search now matches a tag's name or slug in any language.

## [Unreleased] — 2026-10-14 (admin design drift)

### Changed
- **The admin panel follows its own design system again.**
  - Corners use the documented five-step scale.
  - Every modal backdrop and floating shadow comes from one token each.
  - The instrument picker's labels respect the 11px minimum, wrapping to two lines instead of being cut off.
  - Monospace is kept only where fixed width matters: ticket codes, URLs, and lyrics with chords aligned over syllables.
  - The tech-rider cover and the rig build banner lose their thick left stripe.
  - The concert ticket manager and the door-check screen drop the operating-system font and their own pixel sizes for Archivo on the shared type scale, and use the shared focus ring.
  - `app/DESIGN.md` documents the new tokens and the monospace exception.

## [Unreleased] — 2026-10-14 (EPR Manager site)

### Added
- **Caddy can also serve the EPR Manager stack that shares this server**, on its own
  hostname. It is off until the `EPR_SITE_ADDRESS` secret is set, and while off it closes
  any request for that site.
  - Caddy reaches EPR over a shared `edge` Docker network, which the deploy creates.
  - The band site's own routing is unchanged.

## [Unreleased] — 2026-10-09 (post images as files)

### Changed
- **A post's main image is now a file**, uploaded the moment it is picked in the post editor and served from `/storage/post-images/…`, the way block images and release covers already are. It used to be stored as base64 inside the post row, which made every news list response and the News page carry every picture in full. Existing images are moved to files once by a migration.

## [Unreleased] — 2026-10-09 (news list images)

### Fixed
- **A post's main image now shows on the News list** — on the featured card, on every grid card, and on the article page's *More from the blog* cards — where each card drew a striped placeholder regardless of the post. The article page already showed it as its hero; the list endpoint had never been sent the field.

## [Unreleased] — 2026-10-02 (admin polish)

### Changed
- **The admin panel is easier to read in both themes.** Secondary text — hints, table metadata, column headers, the sidebar's group labels — was below the 4.5:1 contrast floor in dark mode and further below it in light mode. The grey ramp was retuned so every text token clears that floor on every surface it sits on, with the hierarchy kept; `pnpm build` now pins those floors (`check-admin-contrast.mjs`).
- **One type scale for the whole panel.** Archivo is self-hosted (no Google Fonts request, and the CSP no longer allows that origin), the body is 14px with 1.4 leading, and page titles, section headings, column headers and badges each have one size and weight across every screen. Nothing renders smaller than 11px any more.
- **Light mode is white cards on an off-white page** instead of grey on grey; dark mode's surfaces step more clearly from page to sidebar to card.
- **The dashboard's six counts are one strip of figures** that link to their sections, in one ink; the career-level checklist stacks each hint under its item instead of squeezing it into a narrow third column; the EPK widget's header wraps on a phone.
- **The admin works on a phone.** The sidebar becomes a drawer behind a menu button, with an Escape key and a scrim to close it; page gutters scale with the viewport.
- The caret, text selection, focus ring and scrollbar inside the admin follow the active theme instead of the browser's defaults; `<select>` lists open in the theme's colour scheme.
- The concerts table prints doors and start times as `19:00 / 20:00` under the *Doors / Start* header instead of emoji.

## [Unreleased] — 2026-10-02 (admin colour lint)

### Added
- `pnpm build` in `app/` now fails on a hardcoded colour in the admin's styles, which would otherwise stay dark when someone switches to light mode. The error names the file and line; colours that must look the same in both themes carry a `token-lint-ignore` comment saying why.

## [Unreleased] — 2026-10-02 (admin light mode)

### Added
- **Light mode for the admin panel.** A *Light mode* switch at the bottom of the sidebar flips the whole panel — sidebar, tables, forms and modals — to a light theme. The choice is remembered per browser; dark stays the default.

### Changed
- Every admin colour is now a `--c-*` variable from `app/src/admin-palette.css` instead of a hardcoded hex, so the light theme is tuned in one file. Dark mode looks exactly as before.

## [Unreleased] — 2026-09-21 (EPK links the tech rider)

### Changed
- **Band profile → EPK links a tech rider from the tech-rider module instead of taking a PDF and a stage-plot image.** The new *Tech rider & stage plot* selector offers riders that have a published version; the press kit on the Contact page then links the rider's permanent page, which carries the stage plot and always shows the latest published version — so republishing a rider updates the press kit with no new EPK version.
- The About page's press cards no longer list the rider or stage plot; the Contact page's press-kit modal has one *Tech rider & stage plot* row instead of two.

### Removed
- `POST|DELETE /api/band-profile/tech-rider` and `/stage-plot`, the `tech_rider_path` / `stage_plot_path` columns (their files are deleted by the migration) and `stage_plot_url` from the profile API and EPK snapshots. `tech_rider_url` keeps its name and now holds `/rider/{token}`.
- Copy keys `rider`, `riderSub`, `stagePlot`, `stagePlotSub`, `download` (About) and `epkStagePlot`, `epkStagePlotMeta` (Contact). Overrides saved under them are dropped.

## [Unreleased] — 2026-09-20 (clips, part 2)

### Added
- **Clips on the release page, the merch item page and the EPK.** A clip attached to a release or a merch item in `/admin/clips` now renders on that page, under a heading editable per language (*Website Modules → Releases → Release page*, *Merch → Item cards & pages*). A clip marked *Show in EPK* is included in the next published EPK version, newest recording first, under *EPK → Sections → Clips heading*. Until now the checkbox and the owner pickers existed but nothing on the public site read them.

### Fixed
- **Switching a module off and rebuilding from the admin left its page served.** The container's start-up script clears the served files before copying in a build, but the rebuild webhook — what the admin's *Rebuild* button and auto-rebuild use — still merged, so a disabled module's page stayed live until the container was recreated. Both paths now sync with `rsync --delete`, which drops what the new build no longer has without ever leaving the live site empty mid-copy.

## [Unreleased] — 2026-09-20 (clips library)

### Added
- **Clips library** — attach YouTube/Vimeo/Instagram/TikTok/Facebook videos and Spotify/SoundCloud/Apple Music players to concerts from `/admin/clips` or straight from the concert form; embed any clip in a news post (or create one from the post editor's *Reference → Clip → Add a new clip…*); the public show page lists its clips with a category label, and a news clip block links back to the show it was recorded at. Facebook, Spotify, SoundCloud and Apple Music are now embed providers everywhere, and audio players render at their own height instead of in a 16:9 box.
- Categories are free text with five presets (live, studio, backstage, interview, other); the presets' public labels are editable per language under *Website Modules → Site-wide → Clips*, and the show page's "Clips" heading under *Shows*.
- Test coverage: Pest (`EmbedProviderTest`, `ClipModelTest`, `ClipTest`, `ConcertTest`, `PostBlockResolverTest`), Vitest (`postBlocks`, `clipCategories`, site-copy `resolve`, web `clipCategory`), admin E2E (`clips.spec`, `post-clip-block.spec`) and public E2E (`concert-clips.spec`).

## [Unreleased] — 2026-09-17

### Added
- **EPK version history in the admin.** The Dashboard's EPK widget and Band Profile → EPK both open a *Version history* modal listing every snapshot ever taken — Live, Pending or Archived — with its date and release reason. From it an archived version can be **made live again** (the current live one is archived in the same step), an archived or pending one can be **deleted**, and a pending draft can be published or discarded as before. The live version is the one thing that cannot be deleted. Until now only the single pending draft was visible anywhere in the admin, and archived versions were locked: nothing could restore or remove them.

### Fixed
- **A published EPK was served as a JSON string, not an object.** `POST /api/epk-versions` encoded the snapshot before handing it to a column Eloquent already encodes, so every stored version was double-encoded and `GET /api/band-profile/epk` returned `"data": "{…}"` for it — the public EPK page would have rendered nothing. It went unnoticed because the dev database had never held a published version. Snapshots are stored correctly now, and a one-off migration repairs any existing rows.
- Publishing an EPK version never flagged the public site for rebuild, so with auto-rebuild on a newly published snapshot had no way to reach `/epk`. It marks `band-profile` dirty now.

## [Unreleased] — 2026-09-17 (site copy)

### Added
- **Every string on the public site is now editable from the admin, per language.** Website Modules used to offer a page title and a lead per module and nothing else; the Shows page's "Where we play" / "Upcoming shows" / "Played shows" headings and subtitles, the About page's "The line-up" / "By the numbers" / "Press & booking" blocks, and roughly 250 other strings — section headings, subtitles, buttons, empty states, form labels, the ticket-checkout modal, the cart, the cookie banner, the privacy policy, the 404 page — were hardcoded. Each is now a field in **Website Modules → *module* → Page copy**, grouped by the page's own sections (collapsible, with the current text shown as the placeholder so an editor sees what the site says before overriding it). Leaving a field empty keeps the default for that language; a rebuild publishes the change.
- **Three new rows in Website Modules that exist for their copy alone:** *Homepage* (hero buttons, section headings, the newsletter box), *Privacy & cookies* (the policy text and the cookie banner) and *Site-wide* (navigation labels, the FAQ block's heading, the 404 page). Like *Footer*, they have no URL slug to move and never appear in the nav.
- `@bandms/site-copy`, a workspace package holding that registry — one file per module listing every string with its English and Polish defaults. The public site reads it for defaults, the admin reads it for the form, so adding a string is one entry in one file and a `t.<key>` read in the section. No migration, no admin change.
- Test coverage: `resolve.spec.ts` (44 cases — the resolver, and registry sanity: unique keys, an English default on every field, nothing over its cap, the pre-existing keys the band's saved overrides live under), three Pest tests for the new rows, an admin E2E for the grouped form and placeholders, and a public E2E (`section-copy.spec.ts`) that saves a Shows heading, rebuilds, and reads it back on `/en/` and `/pl/` — then clears it and checks the default returns.

### Fixed
- **The Polish Shows page rendered English.** `ConcertsSection`, `PostsSection` and `MerchSection` had never had a Polish string dictionary — every heading, subtitle, button and empty state on `/pl/koncerty` (and the news filter, the shop's empty state, "PRE-ORDER", "Sold Out") was English. All of it now has Polish defaults, and the show page's weekday and month names follow the locale too.
- **Ten legacy unlocalised pages (`/concerts`, `/concerts/{slug}`, `/posts`, `/posts/{id}`, `/merch`, `/merch/{slug}`, `/epk`, `/press`, `/videos`, `/newsletter`) were full copies of their localised twins**, in the pre-theme layout, with their own hardcoded English. They now delegate to the same section and detail components the localised routes use — as `/about` and `/releases` already did — with correct hreflang alternates. Five card components only those copies used are gone.
- **The header, the mobile menu and `og:site_name` printed "Skanking Storks" as a literal** rather than the band's name from the profile. All three read the profile now, like the page title and footer already did.
- Release-type labels ("Album", "EP", "Single", "Compilation") were an English-only map; they are copy now, translatable like everything else.
- The Shows map's popup markup inserted the venue name and city into HTML without escaping. It escapes them now, along with the new editable labels.
- **`GET /api/site-config` now serves page copy for the requested locale only** — with one exception. It used to fall back to the other language for any field left empty, which was right while the bag had no defaults and is wrong now that every string has one per language: a Polish-only heading would have leaked onto the English page while the admin promised the English default. The exception: fields that have no default at all (the Contact kicker, the reply-time pill, the footer headings) still show the other language's text rather than nothing, so a band that filled one of those in one language sees no change. FAQ answers keep their fallback throughout — a question has no default to fall back to.
- The privacy page and the cookie banner's link to it now honour the *Privacy & cookies* module switch; *Homepage* and *Site-wide* no longer show a Live/Off toggle the public build never read.
- The header and footer brand fall back to the site's hostname instead of an empty anchor when the band profile cannot be read at build time. The band name is one name in every language — it is never translated and carries no localised label.

## [Unreleased] — 2026-09-16

### Fixed
- **Two admin E2E specs had been red on `main` since #99.** `posts.spec.ts` and `shop.spec.ts` each had a validation test that clicked *Create* on an untouched form; #99 made every form's submit dirty-gated (disabled until something changes), so the click waited 30 s for a button that never enables. Both now assert the gate, dirty a non-name field, and prove the "no title / no name" rule still blocks the submit — the same shape #99 gave `releases.spec.ts`. No product change.
- **Every news date on the public site read "NaN undefined NaN"** — the homepage news rows, the News list (featured post and cards), the article header and its "more from the blog" rows. A post's date is a full timestamp (`2026-09-14T20:01:32Z`), but each surface parsed it with the date-only idiom used for concerts (`new Date(iso + 'T00:00:00')`), producing an Invalid Date that nothing flags: the build stays green because `getDate()` returns `NaN` instead of throwing. All date formatters now share one `parseApiDate()` that accepts both shapes, and the three hand-rolled month-name arrays are gone — which also means Polish news pages now show Polish month names instead of English ones.
- **Draft news posts were published.** A post saved without a "Publish at" date shows as *Draft* in the admin, but the public endpoints applied no filter, so every draft was built into the public site — list, article page, search hits, sitemap. `GET /api/posts` and `/api/posts/{id}` now return published posts only; a draft's URL 404s exactly like a post that never existed. The admin reads through new `GET /api/admin/posts` routes (the same split FAQs already use) so its own list, dashboard count and editor still see drafts. Clearing the date and saving withdraws a post — that already worked and is now pinned by tests. **Every existing dateless post was stamped with its creation date** by a migration, so nothing that was visible before disappears; it just carries the date it was written. Scheduling (a future date) is *not* supported yet — see `TODO.md`.
- **Polish pages showed English month abbreviations on gig and post date rows.** The homepage and the Shows page each reimplemented date formatting with a hardcoded `en-GB` locale instead of using the site's own locale registry, so `/pl/` visitors saw "Sep" instead of "wrz". Both now call a shared `fmtDateParts()` helper that resolves the month name from the requested locale.
- **The not-found page is now in the visitor's language.** A miss under `/pl/` gets the Polish page, under `/en/` the English one, and an unprefixed miss follows the browser's language — the same rule as the homepage redirect. It was English-only, with `lang="en"` and a home link to `/`, for Polish visitors too.
- **Unknown URLs showed nginx's bare "404 Not Found" instead of the site's own not-found page.** The designed page was built on every start and never served, because nginx was never told about it. It now serves it — still with a real 404 status, so search engines don't index missing pages.
- **Every public page title carried the band name twice** — `News — Skanking Storks — Skanking Storks`, on all section and detail pages in both languages. Each page appended the name itself and the layout appended it again; the layout's copy was also a hardcoded literal rather than the band's actual name. The layout is now the only thing that adds the name, and reads it from the band profile.
- **A freshly seeded database served News at `/en/posts` instead of `/en/news`.** The seeder stored no URL slug for the News module, so a fresh install (unlike every migrated one, production included) served it under its internal key. It now seeds `news` explicitly, and a test guards every module the same way so a future one cannot drift apart between fresh and migrated databases.
- **The footer's cookie-settings label and newsletter link used hardcoded `lang === 'pl' ? … : …` ternaries** instead of the same per-locale copy dictionary pattern used everywhere else on the public site — harmless today with two locales, but the exact shape that broke hreflang generation once already. Replaced with a `COPY` dict.
- **A post's embedded link label ("Read more", etc.) could not be translated.** Every other content block field (body, alt text, caption) already supported separate English/Polish text; the embed block's `label` was validated and stored as a plain string. It's now a `{en, pl}` bag end to end — validation, API response, admin editor (adds an EN/PL input pair), and a migration to convert existing rows — matching the pattern used by every other block field.

### Added
- Test coverage pinning the Polish month-abbreviation fix and timestamp parsing (`web/src/lib/i18n.test.ts`), plus a public E2E spec (`news-dates.spec.ts`) that asserts a real date on every news surface in both languages and the embed label's bilingual shape (`postBlocks.spec.ts`, `PostBlockBackfillTest.php`).

## [Unreleased] — 2026-09-15

### Added
- **A friendly maintenance page instead of a raw 502.** Whenever `backend`, `frontend` or `web` is unreachable — mid-rebuild, mid-restart — visitors now see a "we're updating our website, we'll be back soon" page rather than a bare gateway error. Caddy serves it directly, so it works even while every app container is down. Placeholder copy for now; real design to follow.

## [Unreleased] — 2026-09-11

### Added
- **A news post's event date is now derived from the concerts it's linked to, not typed in by hand.** The manual "Event date" field is gone from the post editor; instead, linking a post to one concert shows that concert's date, and linking it to several (a festival appearance across multiple days) shows either a date range or a list of every date, whichever the editor picks. No date is shown at all when no concert is linked. This reuses the existing "Link to…" concert picker already shared with press releases rather than adding a new one.
- **About page sections can be hidden independently.** Website Modules → About now has a "Section visibility" group with two checkboxes — one for the "Band in numbers" stats grid, one for the "Band members" line-up — so either can be switched off without disabling the whole About page. Previously the only way to hide either section was to turn off the entire module. Turning off members now hides its heading too, not just the grid; the stats section still requires real stat data even when its toggle is on.

## [Unreleased] — 2026-09-03 21:44

### Added
- **Bands can be given a contact person.** Every band you share a stage with can now be linked to one or more people from **Authors & Contacts**, so reaching them no longer means remembering who handled them last time. The Other Bands table gained a Contact column with a one-click email link — a phone link when there is no email on file — and searching that table now matches contact names and addresses as well as band names, so typing a manager's name lists every band they look after. The link is editable from either end: pick people on the band, or tick bands on the person. **Message** now addresses the pitch to that person rather than greeting the band by name — “Hi Mia,” over “Hi Iron Fist,” — and names the band in the body instead; where a band has several contacts the pitch page offers a picker. Nothing connected the two before, even though the contact details had been sitting in Authors & Contacts all along.

- **Hero background pictures, chosen from the photo gallery.** A new **Hero Images** page in the admin sets the pictures that sit behind a page's title. There is one **Main** set used across the site, and any page may carry its own set instead — pick a page, choose photos already in the gallery, save. When a set holds more than one picture, one is chosen at random on every visit, so the site does not look the same twice. Pages left alone use Main, so setting one picture is enough to dress the whole site. There was no such field before: the old site stretched the band logo across the hero, and the rewrite kept the logo as the small mark it is now, which is why the background had been blank. As with every other content change, the pictures appear on the public site after a rebuild.

- **The whole site now runs on one address in development.** `http://localhost:8081` serves the public site, the admin panel and the API together, exactly as the deployed site does. Development previously exposed the admin and the public site on two separate ports with nothing in front of them, so no local address behaved like the real one — which is how a blank admin page came to be mistaken for the public site having been deleted.
- **The admin panel can be moved off `/admin`.** One setting relocates the entire panel, so its address is no longer the first thing an automated scanner tries. The default reproduces the addresses the project has always used, so nothing changes unless you opt in. This makes the panel harder to find; it is not a replacement for signing in, and the sign-in limits are unchanged.
- **You can now ask about a date the band is already busy on.** Booked and on-hold dates used to be unclickable, so a promoter whose venue only had that one night had no way through — the enquiry was simply lost. Those dates can now be picked; doing so shows a warning naming the date and asks a second time before anything is handed to the contact form, so nobody requests a taken date by accident. The date stays visibly marked as taken throughout, available dates still take a single click, and the enquiry arrives with the clash noted in its subject so the band can spot it without checking their own calendar.
- **The public site is themeable.** Its look is split into a deliberately plain black-and-white base and a theme that overrides colour, type, shape, elevation and ornament. The band's 2-Tone design ships as the first theme; a second band can be served by adding a stylesheet rather than forking templates. Which theme renders is an attribute on the page, so it can be driven from the CMS later without a rebuild.
- **The whole public site is redesigned.** Contact, Music, Gallery, About, the article view, the release detail page and the site footer now carry the 2-Tone design, and Videos, Press, EPK and Newsletter were restyled to match it.
- **Contact page.** A booking form with a reason picker, direct contact cards, promoter and press links, and an FAQ. Its hero copy, reply-time badge and per-channel notes are editable per language.
- **Availability calendar.** Promoters can browse open, on-hold and booked dates month by month and pick one; the date pre-fills the booking form rather than sending an anonymous enquiry nobody can answer.
- **Press kit modal.** Lists what the band actually has — bio, press photos, logo, streaming stats, tech rider, stage plot — with each row appearing only when its file or page exists.
- **Music page.** Featured release with tracklist, an expandable discography, a "where to listen" band, the music-video gallery with a lightbox, published lyrics, and physical formats tied to a release.
- **Gallery page.** Album cards with photo counts and a press-ready badge, a category filter, and a full lightbox with keyboard control. The press-ready flag has been in the CMS for a long time with nothing showing it.
- **About page, now a website module.** It was an English-only page, absent from the nav and impossible to rename, reorder or switch off. It now has a Polish URL (`/pl/o-nas`) and behaves like every other section.
- **FAQ entries, grouped by subpage.** Questions are assigned to a page in `/admin/faqs` and appear in an FAQ block at the bottom of it. A page with no questions shows no block.
- **Editable page copy per module.** `/admin/website-modules` gained a Page copy panel, so hero lines, badges and captions are edited in the admin instead of in code.
- **The footer is a configurable module.** Its tagline, column headings, booking blurb and rights line are editable per language, and it can be switched off entirely.
- **Press coverage on articles.** A story's coverage now appears as a pull quote in the body and an "In the press" list, each entry naming the publication.
- **Contact is a configurable website module.** It used to be hardcoded into the public site — always rendered, always in the nav, its label and per-locale slug fixed in `web/src`. It now appears in `/admin/website-modules` alongside every other section and can be switched off, renamed per locale, and dragged into any nav position. Disabling it removes the nav link, the footer link, the homepage "Book us" call-to-action, the `/rider` fallback link, and both the localised and legacy `/contact` pages, leaving no dead links behind.
- **Every website module has its own URL slug, per language.** New EN and PL slug fields in the module editor, each showing the path it produces (`/en/shop`) and validated for URL safety and uniqueness. Leaving a slug empty serves the module under its key, so `videos` stays at `/en/videos` however it is labelled.

### Changed
- **Every section page now uses the same header.** Shows, Music, News, Gallery, About, Contact and Merch each carried their own copy of a header that four other pages already shared, identical but for the class names. They now render through the one component, so a change to the page header happens once rather than eleven times. Merch changes most visibly: it was the only section whose title sat small on a light background rather than in the dark band every other page uses, and it now matches them.

- **There is no separate sign-in page.** The admin address shows the sign-in form when signed out and the panel when signed in, so no address exists purely to announce that an admin panel is there. A wrong guess is indistinguishable from any other page that does not exist.
- **The public footer no longer links to the admin.** It appeared on every page, which published the panel address site-wide and would have defeated the point of being able to move it.
- **Music videos appear on the Music page as well as their own page.** Both read the same source, so nothing is duplicated; a band that wants videos only on Music can switch the standalone module off.
- **Renaming a module no longer moves its page.** Public slugs were previously derived from the module's label on every build, so changing "Shop" to "Merch store" silently moved `/en/shop` to `/en/merch-store` and broke every link anyone had saved. Label and URL are now independent: the label controls nav text only, and the URL changes when — and only when — the slug field is edited. Existing slugs were carried over unchanged, so no live URL moved on upgrade.
- **A slug is only cleared when explicitly set to null.** Sending one locale's slug leaves the other untouched, so a partial update cannot silently move the Polish page.
- **The public website is now the only thing that serves public pages.** The admin application still carried its own copy of 27 public pages — home, concerts, releases, news, galleries, merch, cart and checkout, press, the EPK, newsletter and the public rider — left over from before the public site existed. None of them had been reachable by a visitor for some time, so they were quietly rotting: edits made to them changed nothing anyone could see, while looking for all the world like the page being fixed. They are gone, and the admin now carries only sign-in, the fan portal, ticket claim and the band's own rider preview.
- **News posts are now composed from ordered content blocks.** A post's body is a sequence of text, image, embed and reference blocks that the editor arranges; the article page renders them in that order instead of a fixed template order. Existing posts were migrated: content became the first text block, links became embeds, and related items became references, all in the order the page previously rendered them.
- **Post saves now trigger a public-site rebuild.** They never did, so with auto-rebuild enabled a published post could not reach the public site at all.

### Removed
- **The post editor's "Link to…" panel**, replaced by reference blocks. Tours are no longer linkable from a post — they have no public page. The `post_tours` table is retained.

### Fixed
- **The admin address showed an empty page with only a "Sign in" link.** It now opens the panel, and the site's own address opens the site.
- **Newsletter confirmation emails linked to the wrong port.** They pointed at the public-site container directly rather than at the address people actually browse.
- **The calendar's error message asked for something it had just disabled.** When availability could not be loaded it said "pick a date anyway" — while every day in the grid was, correctly, unselectable, because the site did not know which dates were free. It now points at the contact form, which is where a date can actually be given.
- **The availability calendar offered dates it had not checked yet.** While the month's availability was still loading, every day was shown as open and could be picked — including days already booked — so a promoter on a slow connection could request a date the band was not free for. Days now stay greyed and unselectable until the answer arrives, which is how the calendar already behaved when the request outright failed.
- **A shared tech rider link showed a blank sheet.** Every link ever sent to a venue rendered a bare "Technical Rider" heading over an empty page: the public page was reading a title and a body that the rider API has never sent. Venues now get the whole document — stage plot, numbered channel list, monitors, backline, power and RF — and it is rendered by the very same code the band previews with, so the sheet a venue prints and the sheet the band checks can no longer drift apart. Riders published before this fix are covered too; nothing needs re-publishing.
- **The public contact form never worked.** It posted four fields to an endpoint that requires a fifth, so every message sent from the website was rejected. Nothing surfaced it: the form reported the failure as a generic error.
- **The public availability endpoint exposed band members' movements.** It needed no login and returned each musician's full name and role for any date, so anyone could work out who was busy when. It now reports only whether the band is free.
- **Switching a module off left its page online.** The page was correctly dropped from the build, but the published site kept the previous copy, so a section could be disabled and still be served — with stale content — until the container was recreated.
- **A second dialog on the same page did nothing.** Opening the press kit after the availability calendar left an inert button with no visible cause.
- **Several styles silently did nothing.** Seven hover states and one background referenced colours that no longer existed, so they never applied. The build now fails on that rather than shipping it.
- **Member instruments, album locations and press links never appeared** on the public site, despite being filled in, because the site's own type definitions omitted the fields the API was sending.
- **A band member's instrument name always showed in English, even on the Polish site.** Instrument names were stored as a single string, and the public members list was never asked for a language in the first place, so `/pl/o-nas` rendered "Guitar" the same as `/en/about`. Instruments can now be named per language in `/admin/instruments`, the same way tags and posts already are, and the site asks for the page's own language when it fetches the line-up.
- **Saving a person in Authors & Contacts failed with an error yet saved them anyway, and never kept their social links.** Social links could only ever belong to the band or a member, so links owned by an author or a venue were rejected by the database — after the person had already been written. The save both failed and succeeded, and no author or venue social link had ever been stored since the feature shipped. Both now save, and a failure part-way through no longer leaves a half-saved record behind.
- **A contact's social links could show up as the band's own.** The band's public links, its press-kit snapshot and its API response selected everything not belonging to a member, which would have swept in links owned by an author or a venue.
- **Social link order is now kept deliberately.** Dragging links into an order in the editor happened to survive only because every save rewrote the whole list; the order was never actually recorded. It is now stored, so it holds however the links are edited.
- **The homepage no longer links to pages that a disabled module never builds.** Its hero buttons and its Upcoming shows / Music / News sections were gated on whether *content* existed rather than on whether the module was enabled — the two agree until content exists while its module is switched off. With Releases disabled but releases still in the database, the homepage advertised `/en/releases` and every individual release, all of them 404s.

### Security
- **The authors endpoint let a social link be attached to someone else.** Extra fields sent alongside a link's platform and URL were passed straight through to the database, so a link saved against a contact could be attached to a band member as well and would then appear on that member's public profile. Only the platform, URL and position are accepted now. Requires an admin session; the venue and member endpoints were never affected.

## [0.7.1] - 2026-08-20

### Fixed
- **Corrected the E2E triage guidance in `README.md`, `CLAUDE.md` and the tech-rider spec.** 0.7.0 documented a ~2 GB free-RAM floor below which the Playwright suite was said to fail regardless of the code. A run on `64254a1` with 176 MB reported free passed 178/178 in 2.4 minutes, disproving it: `FreePhysicalMemory` counts only unused pages, not reclaimable ones, so a low reading does not mean memory is unavailable. Triage now keys on the failure *signature* — `Zone Allocation failed`, `GPU process launch failed`, a different failing set each run, or 30-second timeouts instead of assertion mismatches — with free RAM as a weak hint at most. The docs no longer justify skipping an E2E run on a low memory reading alone.

## [0.7.0] - 2026-08-20

### Added
- **Published tech rider versions** — a rider can now be *published*, which freezes it as an immutable version and points its public link at that frozen copy. New `tech_rider_versions` table, `POST /api/tech-riders/{id}/versions` to publish, `GET /api/tech-riders/{id}/versions` to list, `DELETE /api/tech-rider-versions/{id}` to remove an archived one. Publishing archives the previous version, and every version keeps its own permalink — so re-sending a corrected rider never breaks the link a venue already has. A "Publish v*n*" button and a version-history modal live in the tech rider editor topbar; unsaved editor changes are saved as part of publishing. Publishing is blocked outright while the rider has no named channels — a blank input sheet is not a document worth sending — while every other gap (unplaced musicians, a musician with no inputs or monitor) is named in the confirm dialog and can be published past.
- **Rider snapshots freeze the resolver's inputs, not its output** (`App\Services\TechRiderSnapshotBuilder`) — a version stores the rider, the saved rigs its placements reference, the musicians it places, and the band logo, rather than a flattened channel list. `app/src/utils/riderResolver.ts` stays the only implementation of the derivation rules; a PHP copy would be a second one, free to drift. Snapshots carry display identity only and never the admin-only band-member fields.
- **Frontend unit tests (Vitest)** — 57 tests covering the three pure modules the tech rider stands on: `riderResolver` (the single derivation point every surface calls), `riderDiff` (what a venue is told changed), and `rigValidation` (the rule that blocks a save). 100% statement, line and function coverage on all three; sub-second, no Docker and no browser. `pnpm test:unit` / `make test-unit`, and the first stage in `scripts/test-all.sh`, ahead of the backend suite and E2E — it needs neither Docker nor a browser, so it fails fastest.
- **Version diff for tech riders** — the version history can compare any version with the one published before it: "+2 channels · 1 monitor changed". Both snapshots are resolved with the same `riderResolver` that renders them and matched by resolved row key, so a row that changed is reported as a change rather than as an unrelated removal and addition. New `GET /api/tech-rider-versions/{id}` serves one snapshot at a time.
- **Duplicate a rider** — `POST /api/tech-riders/{id}/duplicate` and a copy button in the rider sidebar. A festival rider is usually a club rider plus a few channels; the copy carries the stage plot and the production extras, and none of the identity — its own public token, inactive, no versions, and no concert link.
- **Create a rider from a concert** — a "Rider" button on each row of the Concerts admin. Names the rider after the venue and date, links the concert, and pre-fills tonight's lineup from the current members, so the user lands on the one thing that cannot be inferred: the stage plot. Returns 409 if the concert already has a rider.
- **Ask the band to confirm their rigs** — one button emails everyone in tonight's lineup who can sign in, pointing at My Setups; their answer is timestamped against the rider. The rider editor shows who has confirmed and who is still waiting, and My Setups shows a banner for any rider waiting on you. Answers the question completeness cannot: not "is this rig filled in" but "has the person who plays it looked at it recently". New `tech_rider_confirmations` table; confirming is scoped to the caller, never to a member id.
- **Social link ordering** — drag handles on each row of the `SocialLinksEditor` let admins reorder social links; the custom order is persisted to the database (new `position` column on `social_links`) and reflected on the public site after a rebuild.
- **Website Module Management** — admin panel at `/admin/website-modules` to enable or disable each of the 10 public website sections (Concerts, Releases, News, Photos, Press, Videos, Shop, EPK, Tech Rider, Newsletter). Disabled modules are removed from the public site's navigation and their pages redirect to 404. Changes take effect after a rebuild.
- **Public site hot-swap rebuild** — a Node.js webhook server inside the `web` container listens on port 3001 (Docker-internal only). Admins can trigger a full Astro SSG rebuild from the admin panel without restarting the container; a progress bar shows real-time build status (building / done / error) with elapsed time and a 5-minute timeout guard.
- **Auto-rebuild on module changes** — a toggle in the admin panel enables automatic rebuild whenever a module's enabled state is changed.
- **`GET /api/site-config`** — public endpoint returning the enabled/disabled state of all modules; used by the Astro build to gate pages and nav links at build time (fail-open: missing config treats all modules as enabled).
- **`assertSafeSlug`** utility in `app/src/api/client.ts` — validates slug strings before URL interpolation, consistent with the existing `assertSafeId` guard.
- **`SocialLinksEditor` — reusable social links component** — single Vue 3 component (`SocialLinksEditor.vue`) for managing social media links across all entities. Supports all 9 platforms (Spotify, Instagram, Facebook, YouTube, TikTok, Bandcamp, SoundCloud, Twitter/X, Website) with coloured platform indicators. Replaces the per-link CRUD UI in Band Profile (now bulk-save), the inline platform rows in Band Member form, and adds social link support to Authors & Contacts and Venues for the first time.
- **Concert ticket platform** — full ticketing system for concerts: ticket types with sale windows, multi-tier pricing (Early Bird, Regular, VIP), per-order quantity limits, venue capacity checks, and QR-code door scanning. Integrated into the shared checkout alongside merch.
- **Concert slugs** — concerts now have bilingual URL slugs (`slug_en`, `slug_pl`) used by the Astro public site's concert detail pages (`/concerts/[slug]`).
- **Door check admin view** — `/admin/door-check` lets staff scan a ticket code and mark it as scanned in one step.
- **Promo codes for tickets** — promo codes can now be scoped to a specific ticket type in addition to order-wide discounts.
- **Ticket admin panel** — `ConcertTicketsManager` component in the concert admin form lets staff manage ticket types and price tiers inline.
- **Bilingual slug input** (`SlugInput.vue`) — reusable admin form component that auto-generates EN/PL URL slugs from a source field, with manual override and regeneration buttons.
- **Public site redesigns** — `web/` concerts index (Leaflet map + year archive filter), concert detail page (venue map, ticket availability), posts index (news filter), and homepage all redesigned with the Astro 5 island architecture.
- **Astro public site** (`web/`) — a fully static (SSG) public-facing website built with Astro 5, replacing the Vue SPA's public pages. Served by Nginx; built at container startup so the Astro build can reach the backend over Docker networking.
- 20 public pages: home, concerts (index + detail), releases (index + detail), posts (index + detail), EPK, merch (index + detail), photo gallery, music videos, press, contact, newsletter, and token-action pages (newsletter confirm/unsubscribe, public tech rider).
- 9 Vue islands with hydration directives (`client:visible`, `client:idle`, `client:load`): `MobileNav`, `CartIcon`, `CartDrawer`, `ContactForm`, `NewsletterSignup`, `PhotoLightbox`, `AddToCart`, `TokenAction`, `PublicRider`.
- JSON-LD structured data on key pages: `MusicGroup` (home), `MusicEvent` (concert detail), `MusicAlbum` (release detail), `Article` (post detail).
- Cross-island cart state via nanostores (`cartItems`, `cartOpen`, `cartCount`), persisted to `localStorage`.
- `@astrojs/sitemap` integration — generates `sitemap.xml` at build time.
- Caddy routing updated: `/api/*` and `/storage/*` → backend; `/admin*` and `/login` → Vue SPA; all other traffic → Astro public site.
- `make web-dev` and `make web-build` targets; `make logs-web` for the new container.
- `contact_email` field on `BandProfile` — admins can set a general-purpose contact address in the band profile editor; the Contact page uses it as the "General" email with a fallback to `hello@skankingstorks.com`.

### Changed
- **The public rider link now serves a published version, not the live rider** — `GET /api/public/rider/{token}` returns `{ rider, members, profile, version }` instead of the bare rider, and returns **404 until the rider has been published at least once**. A promoter holding the link keeps seeing the sheet they were sent even after a musician edits their saved rig. The token printed on QR codes follows the band forward to whichever version is currently published; each version's own token stays pinned to that version forever. `RiderPublicView` reads everything from the snapshot, so the page went from three requests to one.
- **Tech riders are the single source of truth for their own technical data** (merged in #20, previously undocumented here) — placements reference a `band_member_setups` row plus a sparse per-gig override, and the printed lists (channels, monitors, backline, power, RF) are derived at render time rather than stored. Removed the four "Build from stage plot" banners, the "Import from members" panel, and the `inputs`/`monitors`/`backline`/`power`/`rf_wireless` columns they wrote to.
- Accent colour switched from hardcoded orange (`#E2702A`) to a CSS custom property (`--color-accent`, now teal `#1f8f7a`). All components reference the variable — future rebranding requires a single-line change in `style.css`.
- **Playwright worker count pinned to 2 locally** (was 4). Each worker costs a Chromium instance and a share of the Vite dev server's heap, so halving them halves the peak footprint — enough to stop the dev server dying with `Zone Allocation failed - process out of memory` on a machine short of RAM. It reduces the flakiness rather than curing it: the underlying cause is free memory, not worker count, and below a couple of GB free the suite still loses specs. Override per run with `pnpm test:e2e --workers=4`.

### Fixed
- **Newsletter confirm and unsubscribe links no longer return a server error when their pages are absent** — both blocks had the same nginx `try_files` defect fixed for `/rider/`: the shell page sat in the fallback position, so a missing page caused an internal redirect loop and a 500 rather than a 404. All three token routes now use `$uri/index.html` (never `$uri/`, which triggers a browser-cached 301) with a `=404` terminator.
- **A public rider link returns a clean 404 instead of a server error when the page was never built** — with the tech-rider module disabled, `/rider/{token}` hit an nginx `try_files` whose last parameter was an internal redirect back into the same block, looping until nginx gave up with a 500. A promoter following a stale link now gets a proper not-found page rather than an error.
- **The public site container no longer crash-loops after a local `pnpm` run** — pnpm 10+ writes an `allowBuilds`-only `pnpm-workspace.yaml` into `web/`, and the pnpm@9 pinned in the web image reads any such file as a workspace declaration and refuses to build without a `packages:` field. The stub is now ignored by git and kept out of the Docker build context, so a stray local file can no longer be baked into the image.
- **Adding a blank channel row no longer fails with an unexplained "Failed to save"** — `+ Add row` in any rig editor creates a channel with no instrument name, which `inputs.*.instrument` requires, so the next save was rejected with a generic toast and no indication of which of five tabs held the offending row. The row is now marked where it is created (red border, `aria-invalid`, a count in the table footer), and the save is refused locally with a message naming the row and section. Applies to the tech rider's extra channels, a placement's per-gig override, and a member's saved rigs in both the admin panel and self-service My Setups.
- **Save failures now say what the server rejected** — new `saveErrorMessage()` helper in `app/src/api/client.ts` unwraps `ApiValidationError` to the first field message and its path instead of discarding it. Used by the rig save paths; publishing a rider now aborts if the save it performs first is refused, rather than freezing the last saved state.
- **Public site nav links redirect to wrong port after rebuild** — clicking `/concerts` (or any nav link) from the dev server on port 4322 no longer redirects to `http://localhost/concerts/` (port 80, the Vue SPA). Root cause: Nginx's `try_files $uri $uri/` issues a `301 Permanent` redirect whose `Location` is built from `$host` — stripping the port. Browsers then cache the broken redirect forever. Fixed by switching to `try_files $uri $uri/index.html $uri.html =404`; the SSG index file is now served directly with no redirect at all. Added `absolute_redirect off` as defence-in-depth and documented the footgun in `CLAUDE.md`.
- **Astro Docker build** — pinned pnpm to v9 in the `web/` Dockerfile (pnpm v10 dropped `package.json` `pnpm` field support, blocking `esbuild`/`sharp` post-install scripts); stripped CRLF from `start.sh` so the Linux shebang resolves on Windows-built images; added `web/.gitattributes` to enforce LF line endings for `*.sh` going forward.
- **Astro public pages** — guarded all API array properties with `?? []` before `.length`/`.map()` calls; the Laravel API returns `null` (not `[]`) for empty relationship arrays. Affected: EPK, release detail, post detail, concert detail, merch detail, photos index.
- Admin releases: creating a release no longer fails when the track list contains an untitled entry; empty tracks are silently filtered before the payload is sent to the API.
- Admin concerts: editing an existing concert now correctly trims time fields (doors open, sound check, start time) to HH:MM, preventing the seconds component from leaking into the inputs.
- Admin delete dialogs: `ConfirmDialog` now correctly exposes `role="dialog"` and `aria-modal` for assistive technology.
- Admin Band Profile: section-switcher buttons now carry `role="tab"` and `aria-selected`, matching ARIA authoring practices for tab widgets.
- Admin sidebars: page titles in Band Members, Tech Rider, Setlists, and Users are now proper `<h1>` elements instead of styled `<div>` elements.
- Admin setlists: inline delete confirmation card now has `role="dialog"` and `aria-modal`.
- Tests: fixed a concurrency bug in the Playwright E2E suite where the Logout tests revoked the shared Passport token mid-run, causing up to 38 parallel tests to receive 401 responses and redirect to `/login`. Logout tests now mock the backend endpoint so only frontend behaviour (localStorage cleared, redirect) is verified. All 174 admin E2E tests now pass in parallel.

### Security
- `POST /door-check` now requires a valid Bearer token (`auth:api` middleware); previously it was publicly accessible and returned customer name and order UUID for any guessed ticket code.

## [0.6.0] - 2026-06-15

### Added
- EN/PL i18n across all public views.
- Contact form with honeypot spam protection and `/api/contact` backend endpoint.
- Redesigned Contact page with direct-email cards, promoter resources, and FAQ accordion.

## [0.5.0] - 2026-05-01

### Added
- Public merch store with Stripe Checkout and shopping cart.

## [0.4.0] - 2026-04-01

### Added
- Newsletter double opt-in with spam protection.
