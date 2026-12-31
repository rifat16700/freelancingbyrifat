// functions/_lib/ai-agent/openapi.js
// Generates the OpenAPI 3.1.0 schema dynamically for ChatGPT Custom GPT Actions and REST clients.

import { ALLOWED_ORDER_STATUSES, ALLOWED_PAYMENT_STATUSES } from './tools.js';

export function buildOpenApiSpec(origin) {
    const serverUrl = String(origin || '').replace(/\/+$/, '');
    return {
        openapi: '3.1.0',
        info: {
            title: 'Store AI Agent Gateway API',
            version: '1.0.0',
            description:
                'Portable e-commerce management API protected by Zero-D1 API Key authentication. Supports catalog read/create/update/batch-sort, order management (no delete), and SEO updates.',
        },
        servers: [{ url: serverUrl }],
        components: {
            securitySchemes: {
                bearerAuth: {
                    type: 'http',
                    scheme: 'bearer',
                    description: 'Paste the API key configured as AGENT_API_KEY in Cloudflare Environment Variables.',
                },
            },
        },
        security: [{ bearerAuth: [] }],
        paths: {
            '/api/agent/me': {
                get: {
                    operationId: 'verifyConnection',
                    summary: 'Verify API key, quota usage, and available tools',
                    responses: {
                        '200': { description: 'Authenticated connection details and quota' },
                        '401': { description: 'Missing or invalid API key' },
                        '503': { description: 'Gateway disabled (AGENT_API_KEY not set)' },
                    },
                },
            },
            '/api/agent/categories': {
                get: {
                    operationId: 'listCategories',
                    summary: 'List active store categories',
                    responses: { '200': { description: 'List of active categories' } },
                },
            },
            '/api/agent/products': {
                get: {
                    operationId: 'listProducts',
                    summary: 'Search, filter, and paginate products',
                    parameters: [
                        { name: 'search', in: 'query', schema: { type: 'string' } },
                        { name: 'category_id', in: 'query', schema: { type: 'string' } },
                        { name: 'is_active', in: 'query', schema: { type: 'boolean' } },
                        { name: 'is_featured', in: 'query', schema: { type: 'boolean' } },
                        {
                            name: 'sort',
                            in: 'query',
                            schema: { type: 'string', enum: ['newest', 'price_asc', 'price_desc', 'featured', 'sort_order'] },
                        },
                        { name: 'limit', in: 'query', schema: { type: 'integer', default: 20, maximum: 100 } },
                        { name: 'offset', in: 'query', schema: { type: 'integer', default: 0 } },
                    ],
                    responses: { '200': { description: 'Paginated product list' } },
                },
                post: {
                    operationId: 'createProduct',
                    summary: 'Create a new product',
                    requestBody: {
                        required: true,
                        content: {
                            'application/json': {
                                schema: {
                                    type: 'object',
                                    required: ['name', 'base_price'],
                                    properties: {
                                        name: { type: 'string' },
                                        base_price: { type: 'number', minimum: 0 },
                                        flash_sale_price: { type: 'number', minimum: 0 },
                                        description: { type: 'string' },
                                        sku: { type: 'string' },
                                        slug: { type: 'string' },
                                        category_ids: { type: 'array', items: { type: 'string' } },
                                        gallery_images: { type: 'array', items: { type: 'string' } },
                                        variants: { type: 'array', items: { type: 'object' } },
                                        is_active: { type: 'boolean' },
                                        is_featured: { type: 'boolean' },
                                        sort_order: { type: 'integer' },
                                        tags: { type: 'string' },
                                        seo_title: { type: 'string' },
                                        seo_description: { type: 'string' },
                                        seo_keywords: { type: 'string' },
                                    },
                                },
                            },
                        },
                    },
                    responses: { '201': { description: 'Product created' } },
                },
            },
            '/api/agent/products/sort': {
                post: {
                    operationId: 'sortProducts',
                    summary: 'Batch update sort_order / is_featured for up to 100 products in 1 call',
                    requestBody: {
                        required: true,
                        content: {
                            'application/json': {
                                schema: {
                                    type: 'object',
                                    required: ['items'],
                                    properties: {
                                        items: {
                                            type: 'array',
                                            maxItems: 100,
                                            items: {
                                                type: 'object',
                                                required: ['id'],
                                                properties: {
                                                    id: { type: 'string' },
                                                    sort_order: { type: 'integer' },
                                                    is_featured: { type: 'boolean' },
                                                },
                                            },
                                        },
                                    },
                                },
                            },
                        },
                    },
                    responses: { '200': { description: 'Products sorted' } },
                },
            },
            '/api/agent/products/{id}': {
                get: {
                    operationId: 'getProduct',
                    summary: 'Get a single product by ID, slug, or SKU',
                    parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
                    responses: { '200': { description: 'Product details' }, '404': { description: 'Not found' } },
                },
                patch: {
                    operationId: 'updateProduct',
                    summary: 'Partially update an existing product',
                    parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
                    requestBody: {
                        required: true,
                        content: {
                            'application/json': {
                                schema: {
                                    type: 'object',
                                    properties: {
                                        name: { type: 'string' },
                                        description: { type: 'string' },
                                        base_price: { type: 'number', minimum: 0 },
                                        flash_sale_price: { type: 'number', minimum: 0 },
                                        sku: { type: 'string' },
                                        slug: { type: 'string' },
                                        category_ids: { type: 'array', items: { type: 'string' } },
                                        gallery_images: { type: 'array', items: { type: 'string' } },
                                        variants: { type: 'array', items: { type: 'object' } },
                                        is_active: { type: 'boolean' },
                                        is_featured: { type: 'boolean' },
                                        sort_order: { type: 'integer' },
                                        tags: { type: 'string' },
                                        seo_title: { type: 'string' },
                                        seo_description: { type: 'string' },
                                        seo_keywords: { type: 'string' },
                                    },
                                },
                            },
                        },
                    },
                    responses: { '200': { description: 'Product updated' } },
                },
            },
            '/api/agent/orders': {
                get: {
                    operationId: 'listOrders',
                    summary: 'List recent customer orders',
                    parameters: [
                        { name: 'status', in: 'query', schema: { type: 'string', enum: ALLOWED_ORDER_STATUSES } },
                        { name: 'payment_status', in: 'query', schema: { type: 'string', enum: ALLOWED_PAYMENT_STATUSES } },
                        { name: 'phone', in: 'query', schema: { type: 'string' } },
                        { name: 'search', in: 'query', schema: { type: 'string' } },
                        { name: 'limit', in: 'query', schema: { type: 'integer', default: 20, maximum: 100 } },
                        { name: 'offset', in: 'query', schema: { type: 'integer', default: 0 } },
                    ],
                    responses: { '200': { description: 'Order list' } },
                },
            },
            '/api/agent/orders/{id}': {
                patch: {
                    operationId: 'updateOrder',
                    summary: 'Update order status or payment info (delete prohibited)',
                    parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
                    requestBody: {
                        required: true,
                        content: {
                            'application/json': {
                                schema: {
                                    type: 'object',
                                    properties: {
                                        status: { type: 'string', enum: ALLOWED_ORDER_STATUSES },
                                        payment_status: { type: 'string', enum: ALLOWED_PAYMENT_STATUSES },
                                        payment_trx_id: { type: 'string' },
                                        verify_note: { type: 'string' },
                                    },
                                },
                            },
                        },
                    },
                    responses: { '200': { description: 'Order updated' } },
                },
            },
            '/api/agent/seo': {
                patch: {
                    operationId: 'updateSeo',
                    summary: 'Update SEO metadata for a product or main store',
                    requestBody: {
                        required: true,
                        content: {
                            'application/json': {
                                schema: {
                                    type: 'object',
                                    required: ['target'],
                                    properties: {
                                        target: { type: 'string', enum: ['product', 'store'] },
                                        id: { type: 'string' },
                                        seo_title: { type: 'string' },
                                        seo_description: { type: 'string' },
                                        seo_keywords: { type: 'string' },
                                        slug: { type: 'string' },
                                        tags: { type: 'string' },
                                    },
                                },
                            },
                        },
                    },
                    responses: { '200': { description: 'SEO updated' } },
                },
            },
        },
    };
}
