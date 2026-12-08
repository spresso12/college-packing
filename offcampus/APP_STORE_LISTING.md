# App Store listing: copy and paste into App Store Connect

**Name** (30 characters max)
OffCampus: Student Rideshare

**Subtitle** (30 max)
Split rides with classmates

**Category:** Travel · secondary: Social Networking
**Price:** Free · **Age rating:** 18+
**Bundle ID:** `app.offcampus.ios` (must match Xcode and `capacitor.config.ts`)

**Promotional text** (170 max; can be changed any time without review)
Heading to the airport for break? Find verified students from your school leaving at the same time and split one Uber or Lyft.

**Description**
```
OffCampus helps verified college students share rides to the airport, the city and back to campus.

POST YOUR TRIP
Say where you're going and when you can leave. SFO on Friday between 5 and 7am? Post it in seconds.

GET MATCHED
OffCampus finds students leaving at the same time and going the same way. You approve who rides with you.

MEET, THEN BOOK
The app picks a meeting spot on a road where Uber and Lyft can pick up. Everyone checks in, then one person books the car and the fare is split with Uber Split Fare or a payment app.

JUST LANDED? NEAR ME
At the airport with no plan? Tap Near me to see other students around you heading back to campus right now, plus rides already leaving soon. Turn on airport alerts and your iPhone asks when you arrive at the airport.

ONE PLACE FOR RIDE CHATS
Every ride has its own group chat, all in the Messages tab. Notifications tell you when someone messages, joins or when it's time to leave.

BUILT FOR SAFETY
• Students only: everyone signs up with a school email
• Chat in the app, no need to share phone numbers
• Report or block anyone, reviewed by moderators
• Ratings and a reliability score for no-shows and late cancels

OffCampus helps students coordinate. It doesn't provide rides or take payments: you book with Uber or Lyft as usual. Not affiliated with any university.
```

**Keywords** (100 max, commas, no spaces). Apple rejects other companies' names here, so there's no Uber, Lyft or Stanford.
```
rideshare,carpool,airport,college,student,university,split,fare,sfo,campus,ride,share,taxi,travel
```

**URLs**
- Privacy Policy: `https://offcampusrides.com/privacy`
- Support URL: `https://offcampusrides.com/guidelines`. That page has to show a real contact email,
  so set `SUPPORT_EMAIL` in Vercel first. Right now the site shows a placeholder address.

**What's new in this version:** First release.

**Screenshots:** ready in `app-store/screenshots/` at the 6.9" iPhone size
(1320 × 2868, which App Store Connect also shrinks for smaller iPhones).
Upload them in this order:
1. `1-rides.png`: Rides (the board)
2. `2-ride.png`: a ride with its meeting spot
3. `3-chat.png`: the ride's group chat
4. `4-near-me.png`: Near me, while looking
5. `5-post.png`: Post a trip

They show made-up sample students (Maya, Jordan, Priya, Sam), not real people.

---

## App Review Information

- **Sign-in required:** yes
- **User name:** the `APP_REVIEW_EMAIL` value
- **Password:** the `APP_REVIEW_CODE` value

**Notes:**
```
OffCampus is only for students with a verified school email, so we created a review account.

To sign in: type the user name above, tap "Email me a sign-in link", then type the password into "Or type the code". No email is sent for this account.

OffCampus lets verified students coordinate shared Uber/Lyft rides. It doesn't book rides or process payments: riders book in the Uber or Lyft app.

User safety: "Report" next to every rider (it also lets you block them), "Report" on every chat message, and moderator tools. Account deletion: tap your photo at the top → Delete my account.

Location: "Near me" uses your location only while you're looking (you pick 10 to 90 minutes), rounds it to about 100 meters, and deletes it when you stop. Other students only see roughly how far away you are. "Airport alerts" (off by default, Near me → Airport alerts) uses iOS region monitoring for the nearby airports, so the "Always" permission lets your iPhone tell you when you arrive at an airport, even with the app closed. That check runs on the device: nothing is sent to us unless you then choose to look.
```

## App Privacy answers

Answer **"Yes, we collect data."** For each item below choose **Linked to the user: Yes** and **Used for tracking: No**:

| Data type | Purpose |
|---|---|
| Contact info → Email address | App functionality |
| Contact info → Name | App functionality |
| Contact info → Phone number (optional: emergency contact, Uber Split Fare) | App functionality |
| Location → Precise location (only while using Near me) | App functionality |
| User content → Photos (optional profile photo) | App functionality |
| User content → Other user content (bio, chat messages) | App functionality |
| Identifiers → User ID | App functionality |
| Usage data → Product interaction | Analytics |
