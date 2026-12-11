/** @typedef {{ id: string; label: string; weight: number }} SpamHit */

/** The classifier's answer: a score, the threshold it was held to, and why. */
export class SpamVerdict {
  /**
   * @param {number} score
   * @param {number} threshold
   * @param {SpamHit[]} [hits] Every rule that matched, strongest first; negative
   *   weights are signs of a genuine inquiry
   */
  constructor(score, threshold, hits = []) {
    this.score = score;
    this.threshold = threshold;
    this.hits = hits;
    Object.freeze(this);
  }

  isSuspected() {
    return this.score >= this.threshold;
  }

  /** @returns {string[]} Labels of the rules that raised the score */
  indicators() {
    return this.hits.filter((hit) => hit.weight > 0).map((hit) => hit.label);
  }

  /** @returns {string[]} Rule ids that raised the score (safe to log) */
  indicatorIds() {
    return this.hits.filter((hit) => hit.weight > 0).map((hit) => hit.id);
  }
}
