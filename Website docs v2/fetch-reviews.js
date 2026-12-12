// Fetches the latest Google reviews for the business at build time (optional).
// Set two environment variables in Netlify (Site configuration > Environment variables):
//   GOOGLE_PLACES_API_KEY  - an API key with the "Places API (New)" enabled
//   GOOGLE_PLACE_ID        - the Place ID of the Google Business Profile
// If they're missing, or Google can't be reached, the build carries on using content/reviews.json.
// This script never stops the site from building.
const fs = require('fs');
const path = require('path');

const key = process.env.GOOGLE_PLACES_API_KEY;
const placeId = process.env.GOOGLE_PLACE_ID;
const out = path.join(__dirname, 'content', 'reviews-google.json');

(async () => {
  if (!key || !placeId) {
    console.log('Google reviews: no API key / Place ID set, using content/reviews.json');
    return;
  }
  try {
    const res = await fetch(`https://places.googleapis.com/v1/places/${encodeURIComponent(placeId)}`, {
      headers: {
        'X-Goog-Api-Key': key,
        'X-Goog-FieldMask': 'rating,userRatingCount,reviews,googleMapsUri',
      },
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const d = await res.json();
    const data = {
      fetched: new Date().toISOString(),
      rating: d.rating || null,
      count: d.userRatingCount || 0,
      mapsUrl: d.googleMapsUri || '',
      reviews: (d.reviews || []).map(r => ({
        name: (r.authorAttribution && r.authorAttribution.displayName) || 'Google user',
        rating: r.rating || 5,
        text: (r.text && r.text.text) || (r.originalText && r.originalText.text) || '',
        when: r.relativePublishTimeDescription || '',
      })).filter(r => r.text),
    };
    fs.writeFileSync(out, JSON.stringify(data, null, 2));
    console.log(`Google reviews: fetched ${data.reviews.length} review(s), rating ${data.rating} from ${data.count}`);
  } catch (e) {
    console.log(`Google reviews: could not fetch (${e.message}), using content/reviews.json`);
  }
})();
