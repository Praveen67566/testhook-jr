// Shared by the activity feeds and the lead projection so historical events
// receive the same classification as new ones. Keep the host boundary strict.
export const nyifeEventPredicate = `(
  COALESCE(
    NULLIF(events.metadata #>> '{request,origin}', ''),
    NULLIF(events.metadata ->> 'page_url', ''),
    NULLIF(events.metadata ->> 'origin', ''),
    NULLIF(events.metadata #>> '{request,referrer}', ''),
    NULLIF(events.metadata ->> 'referrer', ''),
    ''
  ) ~* '^https?://([a-z0-9-]+[.])*nyife[.]chat(:[0-9]+)?([/?#]|$)'
  OR COALESCE(events.metadata ->> 'form_name', '') ~* '^nyife([[:space:]]|$)'
  OR events.text ~* '^nyife([[:space:]]|$)'
)`;
