import { pool } from '../configs/db.js';
import { nyifeEventPredicate } from './nyifeEventSql.js';

const nyifeLeadFields = [
  'name', 'email', 'phone', 'company', 'plan', 'demo_date', 'demo_time',
  'page_name', 'form_name', 'source', 'utm_source', 'utm_medium',
  'utm_campaign', 'utm_term', 'utm_content', 'fbclid', 'gclid', 'website',
  'whatsapp_need', 'monthly_customers', 'biggest_challenge',
  'demo_date_end', 'demo_timezone', 'cta',
];

// The homepage popup collects no email and sends only an event. Include that
// existing record as a lead on read without inventing contact data or copying
// it into a second table. The event stays visible in Nyife Events as well.
const nyifeLeadsSource = `
  WITH nyife_leads AS (
    SELECT
      id::text AS id,
      ${nyifeLeadFields.join(', ')},
      created_at,
      id AS sort_id,
      0 AS record_kind
    FROM leads
    WHERE lead_type = 'nyife'

    UNION ALL

    SELECT
      'event-' || events.id::text AS id,
      ${nyifeLeadFields.map((field) => {
        if (field === 'page_name') return 'events.page_name';
        if (['form_name', 'source', 'cta'].includes(field) || /^(utm_|fbclid$|gclid$)/.test(field)) {
          return `NULLIF(BTRIM(events.metadata ->> '${field}'), '')`;
        }
        return `NULLIF(BTRIM(events.metadata #>> '{fields,${field}}'), '')`;
      }).join(',\n      ')},
      events.event_time AS created_at,
      events.id AS sort_id,
      1 AS record_kind
    FROM events
    WHERE ${nyifeEventPredicate}
      AND events.event_info = 'form_submit'
      AND jsonb_typeof(events.metadata #> '{fields,name}') = 'string'
      AND LENGTH(BTRIM(events.metadata #>> '{fields,name}')) > 0
      AND jsonb_typeof(events.metadata #> '{fields,phone}') = 'string'
      AND LENGTH(BTRIM(events.metadata #>> '{fields,phone}')) >= 5
  )
`;

export async function insertLead(leadType, payload) {
  const pageParameters = payload.page_parameters ?? {};

  const query = `
    INSERT INTO leads (
      lead_type,
      name,
      email,
      phone,
      message,
      page_name,
      form_name,
      source,
      responsible,
      stage,
      utm_source,
      utm_medium,
      utm_campaign
    )
    VALUES (
      $1,
      $2,
      $3,
      $4,
      $5,
      $6,
      $7,
      $8,
      $9,
      $10,
      $11,
      $12,
      $13
    )
    RETURNING id::text AS id
  `;

  const values = [
    leadType,

    payload.name,
    payload.email,
    payload.phone,

    payload.message ?? null,

    payload.page_name ?? null,
    payload.form_name ?? null,
    payload.source ?? null,

    payload.responsible ?? null,
    payload.stage ?? null,

    pageParameters.utm_source ?? null,
    pageParameters.utm_medium ?? null,
    pageParameters.utm_campaign ?? null,
  ];

  const result = await pool.query(query, values);

  return result.rows[0];
}

export async function insertNyifeLead(payload) {
  const pageParameters = payload.page_parameters ?? {};

  const query = `
    INSERT INTO leads (
      lead_type,
      name,
      email,
      phone,
      company,
      plan,
      demo_date,
      demo_time,
      page_name,
      form_name,
      source,
      utm_source,
      utm_medium,
      utm_campaign,
      utm_term,
      utm_content,
      fbclid,
      gclid,
      website,
      whatsapp_need,
      monthly_customers,
      biggest_challenge,
      demo_date_end,
      demo_timezone,
      cta
    )
    VALUES (
      'nyife',
      $1,
      $2,
      $3,
      $4,
      $5,
      $6,
      $7,
      $8,
      $9,
      $10,
      $11,
      $12,
      $13,
      $14,
      $15,
      $16,
      $17,
      $18,
      $19,
      $20,
      $21,
      $22,
      $23,
      $24
    )
    RETURNING id::text AS id
  `;

  const values = [
    payload.name,
    payload.email,
    payload.phone,
    payload.company ?? null,
    payload.plan ?? null,
    payload.demo_date ?? null,
    payload.demo_time ?? null,
    payload.page_name ?? null,
    payload.form_name ?? null,
    payload.source ?? null,
    pageParameters.utm_source ?? null,
    pageParameters.utm_medium ?? null,
    pageParameters.utm_campaign ?? null,
    pageParameters.utm_term ?? null,
    pageParameters.utm_content ?? null,
    pageParameters.fbclid ?? null,
    pageParameters.gclid ?? null,
    payload.website ?? null,
    payload.whatsapp_need ?? null,
    payload.monthly_customers ?? null,
    payload.biggest_challenge ?? null,
    payload.demo_date_end ?? null,
    payload.demo_timezone ?? null,
    payload.cta ?? null,
  ];

  const result = await pool.query(query, values);

  return result.rows[0];
}

export async function findLeads({
  page,
  limit,
}) {
  const offset = (page - 1) * limit;

  const [result, countResult] = await Promise.all([
    pool.query(
      `
        SELECT
          id::text AS id,
          lead_type,
          name,
          email,
          phone,
          message,
          page_name,
          form_name,
          source,
          responsible,
          stage,
          utm_source,
          utm_medium,
          utm_campaign,
          created_at
        FROM leads
        WHERE lead_type <> 'nyife'
        ORDER BY created_at DESC, id DESC
        LIMIT $1
        OFFSET $2
      `,
      [
        limit,
        offset,
      ]
    ),
    pool.query(`
      SELECT COUNT(*)::text AS total
      FROM leads
      WHERE lead_type <> 'nyife'
    `),
  ]);

  return {
    leads: result.rows,
    total: Number.parseInt(
      countResult.rows[0]?.total ?? '0',
      10
    ),
  };
}

export async function findNyifeLeads({
  page,
  limit,
}) {
  const offset = (page - 1) * limit;

  const [result, countResult] = await Promise.all([
    pool.query(
      `
        ${nyifeLeadsSource}
        SELECT
          id,
          ${nyifeLeadFields.join(', ')},
          created_at
        FROM nyife_leads
        ORDER BY created_at DESC, sort_id DESC, record_kind ASC
        LIMIT $1
        OFFSET $2
      `,
      [
        limit,
        offset,
      ]
    ),
    pool.query(`
      ${nyifeLeadsSource}
      SELECT COUNT(*)::text AS total
      FROM nyife_leads
    `),
  ]);

  return {
    leads: result.rows,
    total: Number.parseInt(
      countResult.rows[0]?.total ?? '0',
      10
    ),
  };
}
