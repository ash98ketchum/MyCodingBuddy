// backend/src/middleware/pagination.ts
const MAX_PAGE = 100_000;

const toPositiveInt = (value: unknown, fallback: number, max: number): number => {
  const parsed = Math.floor(Number(value));
  if (!Number.isFinite(parsed) || parsed < 1) return fallback;
  return Math.min(parsed, max);
};

export const parseLimit = (limit: unknown, defaultLimit: number, maxLimit = 100): number =>
  toPositiveInt(limit, defaultLimit, maxLimit);

export const parsePagination = (
  query: { page?: unknown; limit?: unknown },
  defaultLimit: number,
  maxLimit = 100
) => {
  const page = toPositiveInt(query.page, 1, MAX_PAGE);
  const limit = parseLimit(query.limit, defaultLimit, maxLimit);
  return { page, limit, skip: (page - 1) * limit };
};
