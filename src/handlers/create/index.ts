import { CallToolRequest } from '@modelcontextprotocol/sdk/types.js';
import { MetabaseApiClient } from '../../api.js';
import { config } from '../../config.js';
import { ErrorCode, McpError } from '../../types/core.js';

interface CreateDashboardRequest {
  name: string;
  collection_id?: number;
  card_ids?: number[];
}

interface CreateDashboardResponse {
  content: { type: string; text: string }[];
}

export async function handleCreate(
  request: CallToolRequest,
  requestId: string,
  apiClient: MetabaseApiClient,
  logDebug: (message: string, data?: unknown) => void,
  logInfo: (message: string, data?: unknown) => void,
  logWarn: (message: string, data?: unknown, error?: Error) => void,
  _logError: (message: string, error: unknown) => void
): Promise<CreateDashboardResponse> {
  const args = request.params?.arguments as unknown as CreateDashboardRequest;

  const name = args?.name;
  const collectionId = args?.collection_id ?? null;
  const cardIds = Array.isArray(args?.card_ids) ? args.card_ids : [];

  if (!name || typeof name !== 'string' || name.trim() === '') {
    logWarn('Missing required parameter: name', { requestId });
    throw new McpError(
      ErrorCode.InvalidParams,
      'name parameter is required and must be a non-empty string'
    );
  }

  logInfo('Creating dashboard', { requestId, name, collectionId, cardCount: cardIds.length });

  // Step 1: Create the dashboard
  const createBody: Record<string, unknown> = { name: name.trim() };
  if (collectionId !== null) {
    createBody.collection_id = collectionId;
  }

  const dashboard = await apiClient.request<any>('/api/dashboard', {
    method: 'POST',
    body: JSON.stringify(createBody),
  });

  const dashboardId = dashboard.id;
  logInfo('Dashboard created', { requestId, dashboardId });

  // Step 2: Add cards via PUT (Metabase v1 POST /api/dashboard/:id/cards can be unreliable)
  if (cardIds.length > 0) {
    logDebug('Adding cards to dashboard', { requestId, dashboardId, cardIds });

    const dashcards = cardIds.map((cardId, index) => ({
      id: -(index + 1),
      card_id: cardId,
      row: index * 8,
      col: 0,
      size_x: 12,
      size_y: 8,
      series: [],
      visualization_settings: {},
      parameter_mappings: [],
    }));

    await apiClient.request<any>(`/api/dashboard/${dashboardId}`, {
      method: 'PUT',
      body: JSON.stringify({ dashcards }),
    });

    logInfo('Cards added to dashboard', { requestId, dashboardId, cardCount: cardIds.length });
  }

  const dashboardUrl = `${config.METABASE_URL}/dashboard/${dashboardId}`;

  return {
    content: [
      {
        type: 'text',
        text: JSON.stringify(
          {
            success: true,
            dashboard: {
              id: dashboardId,
              name: dashboard.name,
              collection_id: dashboard.collection_id,
              cards_added: cardIds.length,
              url: dashboardUrl,
            },
          },
          null,
          2
        ),
      },
    ],
  };
}
