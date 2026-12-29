const DEFAULT_PAGE_LIMIT = 50
const MAX_PAGE_LIMIT = 100

const parsePagination = (query = {}, options = {}) => {
    const requestedDefault = Number(options.defaultLimit)
    const requestedMax = Number(options.maxLimit)
    const maxLimit = Number.isFinite(requestedMax) && requestedMax > 0
        ? Math.floor(requestedMax)
        : MAX_PAGE_LIMIT
    const defaultLimit = Number.isFinite(requestedDefault) && requestedDefault > 0
        ? Math.min(Math.floor(requestedDefault), maxLimit)
        : Math.min(DEFAULT_PAGE_LIMIT, maxLimit)

    const parsedPage = Number.parseInt(query.page, 10)
    const page = Number.isFinite(parsedPage) && parsedPage > 0 ? parsedPage : 1

    const parsedLimit = Number.parseInt(query.limit, 10)
    const limit = Number.isFinite(parsedLimit) && parsedLimit > 0
        ? Math.min(parsedLimit, maxLimit)
        : defaultLimit

    return {
        page,
        limit,
        skip: (page - 1) * limit
    }
}

const buildPaginationMeta = (total, page, limit) => {
    const safeTotal = Math.max(0, Number(total) || 0)
    return {
        total: safeTotal,
        page,
        limit,
        totalPages: safeTotal > 0 ? Math.ceil(safeTotal / limit) : 0
    }
}

module.exports = {
    parsePagination,
    buildPaginationMeta,
    DEFAULT_PAGE_LIMIT,
    MAX_PAGE_LIMIT
}
