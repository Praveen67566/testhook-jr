import { z } from 'zod';

function requiredString(maxLength, minLength = 1) {
  return z
    .string()
    .trim()
    .min(minLength, 'This field is required.')
    .max(maxLength, `Must be ${maxLength} characters or fewer.`);
}

function optionalString(maxLength) {
  return z.preprocess(
    (value) => {
      if (typeof value === 'string') {
        const trimmed = value.trim();

        if (!trimmed) {
          return undefined;
        }

        return trimmed;
      }

      return value;
    },
    z
      .string()
      .max(maxLength, `Must be ${maxLength} characters or fewer.`)
      .optional()
  );
}

const emailSchema = z
  .string()
  .trim()
  .min(1, 'Email is required.')
  .max(254, 'Email is too long.')
  .pipe(
    z.email({
      error: 'Invalid email address.',
    })
  );

const pageParametersSchema = z
  .strictObject({
    utm_source: optionalString(500),
    utm_medium: optionalString(500),
    utm_campaign: optionalString(500),
  })
  .optional();

const nyifePageParametersSchema = z
  .strictObject({
    utm_source: optionalString(500),
    utm_medium: optionalString(500),
    utm_campaign: optionalString(500),
    utm_term: optionalString(500),
    utm_content: optionalString(500),
    fbclid: optionalString(1000),
    gclid: optionalString(1000),
  })
  .optional();

export const leadPayloadSchema = z.strictObject({
  name: requiredString(200),

  email: emailSchema,

  phone: requiredString(40, 5),

  message: optionalString(5000),

  page_name: optionalString(500),

  form_name: optionalString(200),

  source: optionalString(2048),

  responsible: optionalString(200),

  stage: optionalString(100),

  page_parameters: pageParametersSchema,
});

export const nyifeLeadPayloadSchema = z.strictObject({
  name: requiredString(200),

  email: emailSchema,

  phone: requiredString(40, 5),

  company: optionalString(500),

  plan: optionalString(200),

  website: optionalString(2048).pipe(
    z.url({ protocol: /^https?$/ }).optional()
  ),

  whatsapp_need: optionalString(100).pipe(
    z.enum([
      'Bulk broadcasts & campaigns',
      'Automated replies & chatbots',
      'Team inbox & customer support',
      'All of the above',
    ]).optional()
  ),

  monthly_customers: optionalString(120),

  biggest_challenge: optionalString(2000).pipe(
    z.string().min(10, 'Must be at least 10 characters.').optional()
  ),

  demo_date: optionalString(50),

  demo_date_end: optionalString(10).pipe(
    z.iso.date().optional()
  ),

  demo_time: optionalString(50),

  demo_timezone: optionalString(50).pipe(
    z.literal('Asia/Kolkata').optional()
  ),

  cta: optionalString(500),

  page_name: optionalString(500),

  form_name: optionalString(200),

  source: optionalString(2048),

  page_parameters: nyifePageParametersSchema,
}).superRefine((payload, context) => {
  // Only the new range format requires a calendar-valid start date;
  // legacy submissions without an end date retain their existing contract.
  if (!payload.demo_date_end) {
    return;
  }

  if (!z.iso.date().safeParse(payload.demo_date).success) {
    context.addIssue({
      code: 'custom',
      path: ['demo_date'],
      message: 'A valid demo_date (YYYY-MM-DD) is required for a date range.',
    });
    return;
  }

  if (payload.demo_date_end < payload.demo_date) {
    context.addIssue({
      code: 'custom',
      path: ['demo_date_end'],
      message: 'Must be on or after demo_date.',
    });
  }
});
