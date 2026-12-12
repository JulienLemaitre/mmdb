// API routes

export const URL_API_GETALL_COLLECTION_PIECES = "/api/getAll/collectionPieces";
export const URL_API_GETALL_COMPOSERS = "/api/getAll/composers";
export const URL_API_GETALL_COMPOSER_COLLECTION =
  "/api/getAll/composerCollections";
export const URL_API_GETALL_COMPOSER_PIECES = "/api/getAll/composerPieces";
export const URL_API_GETALL_PIECE_PIECE_VERSIONS =
  "/api/getAll/piecePieceVersions";
export const URL_API_GETALL_TEMPO_INDICATIONS = "/api/getAll/tempoIndications";
export const URL_API_GETALL_TEMPO_CATEGORIES = "/api/getAll/tempoCategories";
export const URL_API_GETALL_PERSONS_AND_ORGANIZATIONS =
  "/api/getAll/personsAndOrganizations";
export const URL_API_EXPLORE_FILTER_OPTIONS = "/api/explore/filterOptions";
export const URL_API_GETMANY_PIECEVERSIONS = "/api/pieceVersion/getMany";
export const URL_API_FEEDFORM_SUBMIT = "/api/feedForm";
export const URL_API_REVIEW_START = "/api/review/start";
export const URL_API_TO_REVIEW = "/api/mMSource/toReview";
export const GET_URL_API_REVIEW_SUBMIT = (reviewId: string) =>
  `/api/review/${reviewId}/submit` as const;
export const GET_URL_API_REVIEW_ABORT = (reviewId: string) =>
  `/api/review/${reviewId}/abort` as const;
export const GET_URL_API_SOURCE_EDIT_SUBMIT = (sourceId: string) =>
  `/api/source/${sourceId}/edit` as const;
export const GET_URL_API_SOURCE_EDIT_START = (sourceId: string) =>
  `/api/source/${sourceId}/edit/start` as const;
export const GET_URL_API_SOURCE_EDIT_ABORT = (sourceId: string) =>
  `/api/source/${sourceId}/edit/abort` as const;

// FRONT routes

export const URL_HOME = "/";
export const URL_EXPLORE = "/explore";
export const URL_FEED = "/feed";
export const URL_DASHBOARD = "/dashboard";
export const URL_REVIEW_LIST = "/review";
export const URL_ADMIN = "/admin";
export const URL_LOGIN = "/login";
export const URL_REGISTER = "/register";
export const GET_URL_REVIEW = (reviewId: string) =>
  `/review/${reviewId}` as const;
export const GET_URL_SOURCE_EDIT = (sourceId: string) =>
  `/dashboard/edit/${sourceId}` as const;
