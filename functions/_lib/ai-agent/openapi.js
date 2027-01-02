// functions/_lib/ai-agent/openapi.js
// Generates OpenAPI 3.1.0 schema dynamically for ChatGPT Custom GPT Actions and REST clients (v1.3.0 — 18 Safe Tools).

import { ALLOWED_DEL_REWARDS, ALLOWED_ORDER_STATUSES, ALLOWED_PAYMENT_STATUSES } from './tools.js';

export function buildOpenApiSpec(origin) {
    const serverUrl = String(origin || '').replace(/\/+$/, '');
    return {
        openapi: '3.1.0',
        info: {
            title: 'Store AI Agent Gateway API',
            version: '1.3.0',
            description:
                'Hardened Zero-D1 e-commerce management API (18 safe tools, zero delete). Supports analytics, categories, product CRUD with store-aligned Auto-SEO & private product_source, bulk price/status updates, batch sorting, direct R2 WebP image upload, order lookup & status updates, promo codes, review moderation, and SEO updates.',
        },
        servers: [{ url: serverUrl }],
        components: {
            securitySchemes: {
                bearerAuth: {
                    type: 'http',
                    scheme: 'bearer',
                    description: 'Provide the API key configured as AGENT_API_KEY (or use X-API-Key header).',
                },
            },
        },
        security: [{ bearerAuth: [] }],
        paths: {
            '/api/agent/me': {
                get: {
                    operationId: 'verifyConnection',
                    summary: 'Verify API key, store identity, and available tools',
                    responses: {
                        '200': { description: 'Authenticated connection details and available tools' },
                        '401': { description: 'Missing or invalid API key' },
                        '503': { description: 'Gateway disabled' },
                    },
                },
            },
            '/api/agent/analytics': {
                get: {
                    operationId: 'getStoreAnalytics',
                    summary: 'Get today & 7-day sales KPIs, pending orders/reviews, product counts, and top categories',
                    parameters: [
                        { name: 'tz_offset_hours', in: 'query', schema: { type: 'integer', minimum: -12, maximum: 14, default: 6 } },
                        { name: 'top_categories_limit', in: 'query', schema: { type: 'integer', minimum: 1, maximum: 20, default: 5 } },
                        { name: 'brand_id', in: 'query', schema: { type: 'string' } },
                    ],
                    responses: { '200': { description: 'Live store analytics summary' } },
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
                        { name: 'source_url', in: 'query', schema: { type: 'string' } },
                        { name: 'is_active', in: 'query', schema: { type: 'boolean' } },
                        { name: 'is_featured', in: 'query', schema: { type: 'boolean' } },
                        { name: 'sort', in: 'query', schema: { type: 'string', enum: ['newest', 'price_asc', 'price_desc', 'featured', 'sort_order'] } },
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
                                        flash_sale_price: { type: 'number', minimum: 0, description: 'Discount amount subtracted from base_price' },
                                        description: { type: 'string' },
                                        sku: { type: 'string' },
                                        slug: { type: 'string' },
                                        category_ids: { type: 'array', items: { type: 'string' } },
                                        gallery_images: { type: 'array', items: { type: 'string' } },
                                        variants: { type: 'array', items: { type: 'object' } },
                                        video_url: { type: 'string' },
                                        is_active: { type: 'boolean' },
                                        is_featured: { type: 'boolean' },
                                        sort_order: { type: 'integer' },
                                        tags: { type: 'string' },
                                        seo_title: { type: 'string' },
                                        seo_description: { type: 'string' },
                                        seo_keywords: { type: 'string' },
                                        source_url: { type: 'string', description: 'Private source URL (never exposed publicly; blocks duplicates).' },
                                        product_source: { type: 'object', description: 'Private admin/AI metadata: { url, added_by, source_name, details }.' },
                                        allow_duplicate_source: { type: 'boolean' },
                                    },
                                },
                            },
                        },
                    },
                    responses: { '201': { description: 'Product created' }, '409': { description: 'Duplicate source URL' } },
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
            '/api/agent/products/bulk': {
                post: {
                    operationId: 'bulkUpdateProducts',
                    summary: 'Batch update base_price, flash_sale_price, is_active, or is_featured for up to 50 products in 1 call',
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
                                            minItems: 1,
                                            maxItems: 50,
                                            items: {
                                                type: 'object',
                                                required: ['id'],
                                                properties: {
                                                    id: { type: 'string' },
                                                    base_price: { type: 'number', minimum: 0 },
                                                    flash_sale_price: { type: 'number', minimum: 0 },
                                                    is_active: { type: 'boolean' },
                                                    is_featured: { type: 'boolean' },
                                                },
                                            },
                                        },
                                    },
                                },
                            },
                        },
                    },
                    responses: { '200': { description: 'Bulk update summary' } },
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
                                        video_url: { type: 'string' },
                                        is_active: { type: 'boolean' },
                                        is_featured: { type: 'boolean' },
                                        sort_order: { type: 'integer' },
                                        tags: { type: 'string' },
                                        seo_title: { type: 'string' },
                                        seo_description: { type: 'string' },
                                        seo_keywords: { type: 'string' },
                                        source_url: { type: 'string' },
                                        product_source: { type: 'object' },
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
                get: {
                    operationId: 'getOrder',
                    summary: 'Get full details of a single order by ID',
                    parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
                    responses: { '200': { description: 'Full order record' }, '404': { description: 'Not found' } },
                },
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
            '/api/agent/promos': {
                get: {
                    operationId: 'listPromos',
                    summary: 'List promo/coupon codes with dynamic used_count',
                    parameters: [
                        { name: 'search', in: 'query', schema: { type: 'string' } },
                        { name: 'is_active', in: 'query', schema: { type: 'boolean' } },
                        { name: 'type', in: 'query', schema: { type: 'string', enum: ['public', 'private'] } },
                        { name: 'include_expired', in: 'query', schema: { type: 'boolean', default: true } },
                        { name: 'limit', in: 'query', schema: { type: 'integer', default: 50, maximum: 100 } },
                        { name: 'offset', in: 'query', schema: { type: 'integer', default: 0 } },
                    ],
                    responses: { '200': { description: 'Promo code list' } },
                },
                post: {
                    operationId: 'upsertPromo',
                    summary: 'Create or update a promo/coupon code',
                    requestBody: {
                        required: true,
                        content: {
                            'application/json': {
                                schema: {
                                    type: 'object',
                                    properties: {
                                        id: { type: 'string' },
                                        code: { type: 'string' },
                                        type: { type: 'string', enum: ['public', 'private'] },
                                        disc_type: { type: 'string', enum: ['flat', 'percent'] },
                                        disc_val: { type: 'number', minimum: 0 },
                                        max_cap: { type: ['number', 'null'], minimum: 0 },
                                        min_spend: { type: ['number', 'null'], minimum: 0 },
                                        del_reward: { type: 'string', enum: ALLOWED_DEL_REWARDS },
                                        del_disc_amount: { type: ['number', 'null'], minimum: 0 },
                                        del_disc_cap: { type: ['number', 'null'], minimum: 0 },
                                        is_active: { type: 'boolean' },
                                        usage_limit: { type: ['integer', 'null'], minimum: 0 },
                                        expires_at: { type: ['string', 'null'] },
                                    },
                                },
                            },
                        },
                    },
                    responses: { '201': { description: 'Promo created' }, '200': { description: 'Promo updated' } },
                },
            },
            '/api/agent/promos/{id}': {
                patch: {
                    operationId: 'updatePromo',
                    summary: 'Partially update or toggle a promo code by ID',
                    parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
                    requestBody: { required: true, content: { 'application/json': { schema: { type: 'object' } } } },
                    responses: { '200': { description: 'Promo updated' } },
                },
            },
            '/api/agent/reviews': {
                get: {
                    operationId: 'listReviews',
                    summary: 'List customer product reviews for moderation',
                    parameters: [
                        { name: 'status', in: 'query', schema: { type: 'string', enum: ['pending', 'approved', 'all'] } },
                        { name: 'product_id', in: 'query', schema: { type: 'string' } },
                        { name: 'rating', in: 'query', schema: { type: 'integer', minimum: 1, maximum: 5 } },
                        { name: 'search', in: 'query', schema: { type: 'string' } },
                        { name: 'limit', in: 'query', schema: { type: 'integer', default: 30, maximum: 100 } },
                        { name: 'offset', in: 'query', schema: { type: 'integer', default: 0 } },
                    ],
                    responses: { '200': { description: 'Review list' } },
                },
            },
            '/api/agent/reviews/{id}': {
                patch: {
                    operationId: 'moderateReview',
                    summary: 'Approve or hide a customer review (delete prohibited)',
                    parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
                    requestBody: {
                        required: true,
                        content: {
                            'application/json': {
                                schema: {
                                    type: 'object',
                                    required: ['is_approved'],
                                    properties: { is_approved: { type: 'boolean' } },
                                },
                            },
                        },
                    },
                    responses: { '200': { description: 'Review moderation updated' } },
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
            '/api/agent/media/upload': {
                post: {
                    operationId: 'uploadImage',
                    summary: 'Upload a product image directly to R2 in optimized WebP format with an SEO filename',
                    requestBody: {
                        required: true,
                        content: {
                            'application/json': {
                                schema: {
                                    type: 'object',
                                    properties: {
                                        image_url: { type: 'string', description: 'Public http(s) image URL' },
                                        base64_data: { type: 'string', description: 'Raw base64 or data URI (webp/jpg/png/gif/avif)' },
                                        seo_slug: { type: 'string' },
                                        product_name: { type: 'string' },
                                        alt: { type: 'string' },
                                        convert_webp: { type: 'boolean', default: true },
                                    },
                                },
                            },
                        },
                    },
                    responses: {
                        '201': { description: 'Image uploaded to R2' },
                        '503': { description: 'R2 not configured' },
                    },
                },
            },
        },
    };
}
