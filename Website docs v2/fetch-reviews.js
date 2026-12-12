// Fetches the latest Google reviews for the business at build time (optional).
// Set in Netlify (Site configuration > Environment variables):
//   GOOGLE_PLACES_API_KEY  - an API key restricted to "Places API (New)"  (required)
//   GOOGLE_PLACE_ID        - the Place ID of the Google Business Profile    (optional)
// If GOOGLE_PLACE_ID isn't set, the business is looked up by name (GOOGLE_PLACE_QUERY,
// default "Meridian Accountants Southampton") and the Place ID found is printed in the deploy log.
// If anything is missing or Google can't be reached, the build carries on using content/reviews.json.
// This script never stops the site from building.
const fs = require('fs');
const path = require('path');

const key = process.env.GOOGLE_PLACES_API_KEY;
let placeId = process.env.GOOGLE_PLACE_ID;
const query = process.env.GOOGLE_PLACE_QUERY || 'Meridian Accountants Southampton';
const mustContain = 'meridian accountants';
const out = path.join(__dirname, 'content', 'reviews-google.json');

async function findPlaceId() {
  const res = await fetch('https://places.googleapis.com/v1/places:searchText', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Goog-Api-Key': key,
      'X-Goog-FieldMask': 'places.id,places.displayName,places.formattedAddress',
    },
    body: JSON.stringify({ textQuery: query, regionCode: 'GB' }),
  });
  if (!res.ok) throw new Error(`search HTTP ${res.status} ${await res.text()}`);
  const d = await res.json();
  const list = d.places || [];
  list.forEach(p => console.log(`Google reviews: search found "${p.displayName && p.displayName.text}" (${p.formattedAddress || 'address hidden'}) id=${p.id}`));
  const match = list.find(p => ((p.displayName && p.displayName.text) || '').toLowerCase().includes(mustContain));
  if (!match) throw new Error(`no result named like "${mustContain}" for "${query}"`);
  return match.id;
}

(async () => {
  if (!key) {
    console.log('Google reviews: no API key set, using content/reviews.json');
    return;
  }
  try {
    if (!placeId) {
      placeId = await findPlaceId();
      console.log(`Google reviews: using Place ID ${placeId} (add it as GOOGLE_PLACE_ID in Netlify to skip the search)`);
    }
    const res = await fetch(`https://places.googleapis.com/v1/places/${encodeURIComponent(placeId)}`, {
      headers: {
        'X-Goog-Api-Key': key,
        'X-Goog-FieldMask': 'displayName,rating,userRatingCount,reviews,googleMapsUri',
      },
    });
    if (!res.ok) throw new Error(`details HTTP ${res.status} ${await res.text()}`);
    const d = await res.json();
    const data = {
      fetched: new Date().toISOString(),
      name: (d.displayName && d.displayName.text) || '',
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
    console.log(`Google reviews: ${data.name} - fetched ${data.reviews.length} review(s), rating ${data.rating} from ${data.count}`);
  } catch (e) {
    console.log(`Google reviews: could not fetch (${e.message}), using content/reviews.json`);
  }
})();
