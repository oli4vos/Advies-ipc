/** Mirrors the server's maximum text lengths (server/app/schemas.py), per kind of text. */
export const TEXT_LIMITS = {
  situation: 20_000,
  question: 2_000,
  externalAi: 20_000,
  intakeAnswer: 500,
  claimMessage: 500,
  informationQuestion: 2_000,
  informationAnswer: 10_000,
  /** Also sent as the comment on the AI draft, which is the shorter of the two. */
  reviewNotes: 2_000,
  answerSection: 5_000,
} as const;
