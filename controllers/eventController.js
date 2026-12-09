import {
  insertWhatsappEvent,
  findWhatsappEvents,
  findNyifeEvents,
} from '../services/eventService.js';

import { whatsappEventPayloadSchema } from '../validations/eventSchema.js';
import {
  createAdminPageUrl,
  createPagination,
  formatAdminDate,
  formatMetadata,
  parsePagination,
  shouldReturnAdminJson,
  toIsoDate,
} from '../utils/admin-view.js';

function formatValidationErrors(error) {
  const fields = {};

  for (const issue of error.issues) {
    const field = issue.path.join('.') || 'body';

    if (!fields[field]) {
      fields[field] = issue.message;
    }
  }

  return fields;
}

export async function createWhatsappEvent(req, res, next) {
  try {
    const validation = whatsappEventPayloadSchema.safeParse(
      req.body
    );

    if (!validation.success) {
      return res.status(400).json({
        success: false,
        error: 'Invalid request data.',
        fields: formatValidationErrors(
          validation.error
        ),
      });
    }

    /*
     * Request information that can be useful
     * for understanding where the WhatsApp
     * click came from.
     *
     * We intentionally do not store:
     * - cookies
     * - authorization headers
     */
    const requestMetadata = {
      ip: req.ip ?? null,

      user_agent:
        req.get('user-agent') ?? null,

      referrer:
        req.get('referer') ?? null,

      origin:
        req.get('origin') ?? null,

      accept_language:
        req.get('accept-language') ?? null,
    };

    const event = await insertWhatsappEvent(
      validation.data,
      requestMetadata
    );

    return res.status(201).json({
      success: true,
      id: event.id,
      message: 'WhatsApp event received.',
    });
  } catch (error) {
    next(error);
  }
}

export function getWhatsappEvents(req, res, next) {
  return getEvents(req, res, next, {
    findEvents: findWhatsappEvents,
    pathname: '/whatsapp',
    title: 'WhatsApp events',
    activePage: 'jr-whatsapp',
    eyebrow: 'JR Compliance · Click activity',
    description: 'Inspect WhatsApp clicks and the page context captured with each event.',
    activity: 'WhatsApp',
    emptyDescription: 'New WhatsApp click events will appear here.',
  });
}

export function getNyifeEvents(req, res, next) {
  return getEvents(req, res, next, {
    findEvents: findNyifeEvents,
    pathname: '/nyife/events',
    title: 'Nyife events',
    activePage: 'nyife-events',
    eyebrow: 'Nyife · Activity',
    description: 'Review Nyife form submissions, WhatsApp clicks and other activity.',
    activity: 'Nyife',
    emptyDescription: 'New Nyife activity will appear here.',
  });
}

async function getEvents(req, res, next, eventPage) {
  try {
    const { page, limit } = parsePagination(
      req.query
    );

    const { events, total } =
      await eventPage.findEvents({
        page,
        limit,
      });

    const response = {
      success: true,
      page,
      limit,
      count: events.length,
      total,
      events,
    };

    res.vary('Accept');

    const returnJson = shouldReturnAdminJson(req);
    const lastPage = Math.max(
      Math.ceil(total / limit),
      1
    );

    if (!returnJson && page > lastPage) {
      return res.redirect(
        302,
        createAdminPageUrl(
          eventPage.pathname,
          lastPage,
          limit,
          req.query.format === 'html'
            ? 'html'
            : undefined
        )
      );
    }

    if (returnJson) {
      return res.status(200).json(response);
    }

    return res.status(200).render('whatsapp', {
      ...response,
      eventPage,
      pagination: createPagination({
        pathname: eventPage.pathname,
        page,
        limit,
        total,
        count: events.length,
        format:
          req.query.format === 'html'
            ? 'html'
            : undefined,
      }),
      formatAdminDate,
      formatMetadata,
      toIsoDate,
    });
  } catch (error) {
    next(error);
  }
}
