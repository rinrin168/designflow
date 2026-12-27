// Every failure a person can meet, in plain words. Messages say what happened and what to do next.
const ERRORS = {
  not_found: [404, 'That address does not exist.'],
  bad_method: [405, 'That request is not supported here.'],
  bad_request: [400, 'The review request could not be read. Reload the page and try again.'],
  wrong_code: [401, 'That access code is not right. Check it and try again.'],
  too_many_attempts: [429, 'Too many wrong access codes. Wait 15 minutes and try again.'],
  context_missing: [422, 'Name the page and say who it is for, then try again.'],
  image_type: [415, 'That file is not a PNG, JPEG or WebP image. Choose a screenshot in one of those formats.'],
  image_broken: [422, 'That image could not be read. Try exporting the screenshot again.'],
  image_small: [422, 'That image is too small to review. Use a screenshot at least 200 px wide and high.'],
  image_large: [413, 'That image is too large to review. Crop it to one screen and try again.'],
  person_limit: [429, 'You have used all your reviews for today. The count starts again at midnight UTC.'],
  day_limit: [429, 'DesignFlow has reached its limit of reviews for today. Try again tomorrow.'],
  already_running: [429, 'You already have a review running. Wait for it to finish.'],
  busy: [503, 'Other reviews are running right now. Try again in a minute.'],
  unavailable: [503, 'The AI review is not available yet.'],
  ai_failed: [502, 'The AI review did not work this time. Try again in a few minutes.'],
  ai_refused: [422, 'The AI declined to review this screenshot. Try a different one.'],
  ai_unusable: [502, 'The AI review came back without usable evidence, so there is nothing to show. Try again.'],
  timeout: [504, 'The review took too long and was stopped. Try again.'],
  server_error: [500, 'Something went wrong on our side. Try again in a few minutes.'],
};

export class ReviewError extends Error {
  /** free: the AI provider did no work, so the review is not counted. */
  constructor(code, { free = false } = {}) {
    super(ERRORS[code][1]);
    this.code = code;
    this.status = ERRORS[code][0];
    this.free = free;
  }
}
