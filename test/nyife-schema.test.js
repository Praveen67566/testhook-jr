import assert from 'node:assert/strict';
import { test } from 'node:test';
import { nyifeLeadPayloadSchema } from '../validations/leadSchema.js';

const contact = {
  name: 'Demo User',
  email: 'demo@example.test',
  phone: '+15550123456',
};

test('Nyife accepts every use case, free-text volumes and same-day demo ranges', () => {
  for (const whatsapp_need of [
    'Bulk broadcasts & campaigns',
    'Automated replies & chatbots',
    'Team inbox & customer support',
    'All of the above',
  ]) {
    const result = nyifeLeadPayloadSchema.parse({
      ...contact,
      website: 'https://example.test/',
      whatsapp_need,
      monthly_customers: ' About 5,000 customers ',
      biggest_challenge: 'We need faster follow-ups.',
      demo_date: '2026-12-14',
      demo_date_end: '2026-12-14',
      demo_time: '10:30',
      demo_timezone: 'Asia/Kolkata',
      cta: 'Book a demo',
    });
    assert.equal(result.monthly_customers, 'About 5,000 customers');
    assert.equal(result.demo_date_end, result.demo_date);
  }
});

for (const [label, fields, invalidField] of [
  ['unsafe website scheme', { website: 'javascript:alert(1)' }, 'website'],
  ['non-HTTP website', { website: 'ftp://example.test/' }, 'website'],
  ['relative website', { website: 'example.test' }, 'website'],
  ['unknown use case', { whatsapp_need: 'Something else' }, 'whatsapp_need'],
  ['numeric customer volume', { monthly_customers: 5000 }, 'monthly_customers'],
  ['oversize customer volume', { monthly_customers: 'x'.repeat(121) }, 'monthly_customers'],
  ['short challenge', { biggest_challenge: 'Too short' }, 'biggest_challenge'],
  ['oversize challenge', { biggest_challenge: 'x'.repeat(2001) }, 'biggest_challenge'],
  ['impossible end date', { demo_date: '2026-02-01', demo_date_end: '2026-02-30' }, 'demo_date_end'],
  ['invalid date syntax', { demo_date: '2026-12-14', demo_date_end: '14/12/2026' }, 'demo_date_end'],
  ['range without start', { demo_date_end: '2026-12-14' }, 'demo_date'],
  ['invalid range start', { demo_date: '2026-02-30', demo_date_end: '2026-03-01' }, 'demo_date'],
  ['reversed range', { demo_date: '2026-12-15', demo_date_end: '2026-12-14' }, 'demo_date_end'],
  ['unsupported timezone', { demo_timezone: 'UTC' }, 'demo_timezone'],
  ['oversize CTA', { cta: 'x'.repeat(501) }, 'cta'],
  ['unknown top-level field', { unexpected: 'value' }, ''],
  ['unknown tracking field', { page_parameters: { unexpected: 'value' } }, 'page_parameters'],
]) {
  test(`Nyife rejects ${label}`, () => {
    const result = nyifeLeadPayloadSchema.safeParse({ ...contact, ...fields });
    assert.equal(result.success, false);
    assert.ok(result.error.issues.some((issue) => issue.path.join('.') === invalidField));
  });
}

test('legacy schedule text remains valid without a new range', () => {
  assert.equal(nyifeLeadPayloadSchema.safeParse({
    ...contact,
    demo_date: 'Next week',
    demo_time: 'Afternoon',
  }).success, true);
});
