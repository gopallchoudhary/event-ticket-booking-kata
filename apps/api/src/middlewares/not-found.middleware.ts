import type { RequestHandler } from "express";
import { sendApiError } from "../common/utils/api-response";

export const notFoundMiddleware: RequestHandler = (_request, response) => {
  sendApiError(response, 404, "NOT_FOUND", "API route not found.");
};
