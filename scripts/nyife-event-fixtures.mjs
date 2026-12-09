// Historical event shapes from the frontend, with synthetic contact details.
// These rows exercise the actual SQL filters, rather than a database stub.
export async function seedNyifeEventFixtures(client) {
  const contact = { name: '<script>popup()</script>', phone: '+15550123450' };
  const cases = [
    { feed: 'nyife', lead: true, metadata: {
      request: { origin: 'https://nyife.chat' }, fields: contact,
      form_name: 'Homepage popup', source: 'Google Ads', cta: 'Get Started',
      utm_source: 'google', utm_medium: 'cpc', utm_campaign: 'popup-test',
      utm_term: 'business', utm_content: 'header', gclid: 'test-click',
    } },
    { feed: 'nyife', event_info: 'whatsapp_click', metadata: {
      request: { origin: 'https://nyife.chat' }, fields: contact,
    } },
    { feed: 'nyife', event_info: 'call_click', metadata: {
      request: { origin: 'https://nyife.chat' },
    } },
    { feed: 'nyife', lead: true, metadata: {
      page_url: 'https://www.nyife.chat:443/?utm_source=meta',
      fields: { name: 'Historical popup', phone: '+15550123451' },
    } },
    { feed: 'nyife', lead: true, metadata: {
      form_name: 'Nyife Homepage Popup', page_url: 'http://localhost:3000/',
      fields: { name: 'Local popup', phone: '+15550123452' },
    } },
    { feed: 'nyife', text: 'Nyife Homepage Popup submitted', metadata: {} },
    { feed: 'nyife', metadata: { request: { referrer: 'https://nyife.chat/' } } },
    { feed: 'nyife', metadata: { origin: 'https://NYIFE.CHAT' } },
    { feed: 'nyife', metadata: { referrer: 'https://app.nyife.chat/' } },
    { feed: 'nyife', metadata: {
      request: { origin: 'https://nyife.chat' }, fields: { name: 'No phone' },
    } },
    { feed: 'nyife', metadata: {
      request: { origin: 'https://nyife.chat' }, fields: { name: '   ', phone: '+15550123450' },
    } },
    { feed: 'nyife', metadata: {
      request: { origin: 'https://nyife.chat' }, fields: { name: { invalid: true }, phone: 12345 },
    } },
    { feed: 'whatsapp', metadata: { page_url: 'https://nyife.chat.example.com/' } },
    { feed: 'whatsapp', metadata: { page_url: 'https://nyife.chat:443@example.com/' } },
    { feed: 'whatsapp', metadata: { page_url: 'https://notnyife.chat/' } },
    { feed: 'whatsapp', metadata: {
      request: { origin: 'https://jrcompliance.com', referrer: 'https://nyife.chat/' },
    } },
    { feed: 'whatsapp', metadata: {} },
    { feed: 'call', event_info: 'call_click', metadata: {} },
  ];

  const fixtures = [];
  for (const [index, fixture] of cases.entries()) {
    const event = {
      event_info: 'form_submit', page_name: '/', text: `Fixture ${index}`,
      ...fixture,
    };
    const { rows } = await client.query(`
      INSERT INTO events (event_info, page_name, text, metadata, event_time)
      VALUES ($1, $2, $3, $4::jsonb, '2026-01-01T00:00:00Z')
      RETURNING id::text AS id
    `, [event.event_info, event.page_name, event.text, JSON.stringify(event.metadata)]);
    fixtures.push({ ...event, id: rows[0].id });
  }
  return fixtures;
}
