import { normalizeText } from "./normalizer.js";

/**
 * Every scoring rule and threshold for SolicitationClassifier, in one place.
 *
 * Two kinds of rule:
 *
 * - PATTERNS match the normalized message (normalizeText: lower-case words,
 *   no punctuation or apostrophes, links replaced by "urltoken"). Each one
 *   that matches adds its weight once.
 * - SIGNALS are facts the classifier works out itself (links, repeats,
 *   blocklists). Their weights and labels live here too.
 *
 * Rules are written for the *direction* of the offer. "We need SEO for our new
 * site" is a client; "we offer SEO services" is a vendor. So single keywords
 * weigh little or nothing, and phrases that pitch something to "you" weigh
 * most. Negative weights mark a genuine inquiry.
 *
 * To tune for a site, pass overrides from the config (the `spam` key):
 *
 *   threshold: 6,                          // score that flags a message
 *   weights: { seo_mention: 0 },           // re-weight or switch off a rule by id
 *   phrases: { "press release": 3 },       // extra phrases, each with a weight
 *   blocked_senders: ["@spam.example", "pitch@agency.example"],
 *   blocked_terms: ["casino"],             // flags the message outright
 *   max_links: 3,
 *
 * The patterns run on normalized text, which is plain ASCII, with no flags,
 * exactly as in the PHP version; PCRE and JS agree on every construct used.
 */

/**
 * @typedef {object} Rule
 * @property {string} id
 * @property {string} category
 * @property {number} weight
 * @property {string} label
 * @property {RegExp} pattern
 */

/** @typedef {{ weight: number; label: string }} Signal */

export const DEFAULT_THRESHOLD = 6;

/** Genuine-inquiry signals can lower a score by at most this much */
export const MAX_CREDIT = 4;

/** Categories that count as promotional language for the link signals */
export const PROMOTIONAL = Object.freeze(["seo", "pitch", "offer", "product", "pricing", "cta"]);

/** Hosts that hide where a link goes */
export const LINK_SHORTENERS = Object.freeze([
  "bit.ly", "tinyurl.com", "t.co", "goo.gl", "cutt.ly", "rb.gy", "is.gd", "ow.ly", "buff.ly",
  "shorturl.at", "tiny.cc", "rebrand.ly", "lnkd.in", "t.ly", "surl.li", "urlz.fr",
]);

const r = String.raw;

/** @type {ReadonlyArray<[string, string, number, string, string]>} [id, category, weight, label, pattern] */
const PATTERNS = [
  // --- Unsolicited SEO and marketing --------------------------------------
  ["seo_pitch", "seo", 3, "SEO services pitch",
    r`\b(seo|search engine optimi[sz]ation|sem|ppc|smo|smm) (and \w+ )?(services?|experts?|agency|agencies|company|packages?|plans?|audit|specialists?|consultants?|strategy|campaigns?|proposal|report|work|team|professionals?)\b`],
  ["search_ranking", "seo", 3, "Promises search rankings or traffic",
    r`\b(first page|1st page|page one|page 1|top (\d+ )?(positions?|spots?|results?|rank\w*)|number one)\b.{0,40}\b(google|search|bing|yahoo)\b`
    + r`|\b(google|search engines?|bing)\b.{0,30}\b(first page|1st page|page one|page 1|top (\d+ )?(positions?|spots?|results?|rank\w*))\b`
    + r`|\b(google|search engine|keyword|search) rank(ing|ings)?\b`
    + r`|\brank(ing)? (higher|better|well|you|your (site|website|business)|on google|in google|on the first)\b`
    + r`|\borganic (traffic|reach|visitors|growth|leads|search)\b`
    + r`|\b(more|increase|boost|drive|grow|double|triple|improve) (your |website |web |organic |targeted |quality |more )*(traffic|visibility|rankings?)\b`],
  ["link_building", "seo", 4, "Link building or guest posts",
    r`\b(back ?links?|link building|guest post\w*|sponsored (post|article|content)\w*|domain authority|link exchange|link insertions?|do ?follow|niche edits?|paid (post|article)s?|publish (an? |my |our )?(article|post) on your)\b`],
  ["marketing_services", "seo", 2, "Marketing services offer",
    r`\b(digital|online|internet|social media|email|content|influencer|performance|video) marketing (services?|agency|company|experts?|solutions|packages?|campaigns?|strategy|team|plan)\b`
    + r`|\bgoogle (ads|adwords|my business|business profile|maps) (management|optimi[sz]ation|rank\w*|listing|experts?|services?|campaigns?)\b`
    + r`|\b(social media|facebook|instagram|linkedin|tiktok) (management|managers?|ads|advertising|growth|followers)\b`],
  ["seo_mention", "seo", 1, "Mentions SEO",
    r`\bseo\b`],

  // --- Website audit and redesign pitches ---------------------------------
  ["site_reviewed", "pitch", 3, "Says they reviewed your website",
    r`\b(noticed|reviewed|analy[sz]ed|audited|checked( out)?|went through|going through|had a look at|took a look at|was (checking|reviewing|analy[sz]ing)|were (checking|reviewing)|looked (over|through)|been (through|reviewing)) (your|the) (company s |companys |business )?(web ?site|site|web ?page|online presence|landing page|home ?page|google (listing|business profile)|business online|store)\b`],
  ["site_found", "pitch", 1, "Opens with having found your website",
    r`\b(came across|come across|stumbled (on|upon|across)|found|visited|visiting|was (on|looking at|browsing)|were (looking at|browsing)|looked at) (your|the) (company s |companys |business )?(web ?site|site|web ?page|online presence|home ?page|business online)\b`],
  ["site_problems", "pitch", 3, "Claims problems with your website",
    r`\byour (web ?site|site|web ?page|home ?page|online presence|google listing|business listing|landing page)\b.{0,60}\b(issues?|errors?|problems?|bugs?|slow|outdated|out of date|not (ranking|showing|mobile|optimi[sz]ed|secure|performing|getting|appearing|responsive|user friendly)|isnt|doesnt|lacks?|lacking|missing|could (be|rank|perform|look|do|get|use|benefit)|needs? (a|an|some|to be|improvement|work|redesign|updat\w+|attention)|has (a few|some|several|major|critical|technical|great potential|potential)|is (not|losing|missing|underperforming|lacking)|can be improved|deserves)\b`
    + r`|\b(issues?|errors?|problems?|bugs|mistakes|improvements?|weaknesses|opportunities|suggestions|ideas|flaws) (with|on|in|for|to improve|regarding|about) your (web ?site|site|page|online presence)\b`],
  ["free_offer", "pitch", 3, "Offers a free audit, mockup or proposal",
    r`\b(free|complimentary|no cost|no obligation|free of (charge|cost)) (\w+ ){0,2}(audit|analysis|review|report|mock ?up|proposal|quote|quotation|consultation|demo|samples?|home ?page|design|assessment|strategy session|video|estimate|draft|prototype|redesign|website)\b`],
  ["redesign_offer", "pitch", 3, "Offers to redesign or improve your website",
    r`\b(redesign|re design|revamp|rebuild|upgrade|improve|optimi[sz]e|moderni[sz]e|refresh|fix|update|maintain|manage|promote|rank|market|audit) (of )?your (\w+ )?(web ?site|site|web ?page|online presence|landing page|store|app|logo|brand\w*|business online|social media|google (listing|ranking))\b`],
  ["growth_promise", "pitch", 2, "Promises growth for your business",
    // "your" or "more" is required: "double bookings happen every week" is a client's problem
    r`\b((boost|increase|grow|skyrocket|double|triple|maximi[sz]e|improve|scale|multiply) your|(generate|get( you)?|bring( you)?|drive|win|attract) more) (\w+ )?(sales|leads|revenue|conversions?|customers|clients|bookings|roi|profits?|calls|inquiries|enquiries|engagement|followers|online presence|business growth|visibility|income)\b`
    + r`|\b(want|need|looking for|ready for) more (clients|customers|leads|sales|traffic|bookings|patients|calls)\b`
    + r`|\btake your (business|brand|website|company) to the next level\b`],

  // --- Vendors offering their own services --------------------------------
  ["offer_to_you", "offer", 3, "Offers to do work for you",
    r`\b(we|i|wed|id) (can|could|would love to|love to|would like to|like to|want to|am able to|are able to|will) (also )?(help|offer|provide|build|design|develop|create|redesign|deliver|assist|support|get|make|give|show|increase|improve|boost|rank|grow|optimi[sz]e|do|handle|fix|write|produce|bring|place|put|save) (you|your)\b`
    + r`|\b(help|helping|helped|work with|working with|assist\w*|serve|serving) (businesses|companies|brands|clients|business owners|agencies|startups|firms|organi[sz]ations|entrepreneurs|professionals) (like (yours|you)|just like|such as yours|grow|scale|get|increase|generate|save|automate|improve|reach|rank|to |with |in )`
    + r`|\b(business(es)?|compan(y|ies)|agenc(y|ies)|brands?|firms?) like yours\b`],
  ["states_offer", "offer", 2, "States what they sell",
    r`\b(we|i) (also )?(offer|provide|speciali[sz]e in|are offering|am offering|deal in|supply|sell|are a (leading|professional|top|full service|reputed|trusted))\b`
    + r`|\bour (services|team of|agency|experts|developers|designers|portfolio|packages|price list|rates|offerings?|company (offers|provides|speciali[sz]es|is a|has been)|clients (include|see|get|have)|expertise|specialists)\b`],
  ["vendor_intro", "offer", 2, "Introduces a vendor or agency",
    r`\b(we are|were|i am|im|i work (for|with|at)|i represent|this is \w+ from|my name is \w+( \w+)? (from|with|and i (am|work|represent))|reaching out (from|on behalf of))\b.{0,50}\b(agency|outsourcing|offshore|software (development )?(company|firm|house)|development (company|firm|agency|team)|web (design|development) (company|agency|firm)|it (company|firm|services|consult\w+)|marketing (company|firm|consultant)|freelanc\w+|virtual assistant|business development|sales (manager|executive|representative|team)|account (manager|executive)|seo (expert|specialist|consultant)|(web|graphic|app|wordpress|shopify|full stack|software) (designer|developer|engineer)|digital (agency|marketer)|studio|solutions provider)\b`],
  ["outsourcing", "offer", 3, "Outsourcing or white-label offer",
    r`\b(outsourc\w+|white ?label|offshore (team|developers?|development|partner)|dedicated (developers?|team|resources?)|hire (our|dedicated|remote|a virtual|offshore)|staff augmentation|virtual assistants?|resource augmentation|(development|technology|tech|outsourcing|delivery) partner for your|partner(ship)? with (your|you|agencies))\b`],
  ["lead_gen", "offer", 3, "Lead generation or contact lists",
    r`\b(lead generation|generate (more |quality |qualified |targeted |high quality |warm |b2b |new )+leads|(qualified|targeted|exclusive|verified|warm|b2b|pre qualified|high quality|fresh) leads|(email|contact|business|b2b|mailing|prospect|customer|decision makers?) (list|lists|database|data ?base)|appointment setting|cold (email\w*|calling|outreach)|\d+ (leads|appointments|meetings|customers|clients) (per|a|every|each|in) (day|week|month|\d+ days))\b`],
  ["unrelated_service", "offer", 2, "Promotes an unrelated service",
    r`\b(explainer videos?|(video|animation) (editing|production|creation)|logo design|app store optimi[sz]ation|(web|website|app|software|wordpress|shopify|e ?commerce|mobile app) (design|development|designing|redesign) (and \w+ )?(services?|company|agency|team|experts?|at)|content writing|article writing|blog writing|copywriting|graphic design(ing)? services?|data entry|book ?keeping|accounting services|payroll services|cyber ?security (audit|services)|(google|facebook|yelp|trustpilot|5 star|five star) reviews?|press releases?|wikipedia page|amazon (listing|fba|store)|telemarketing|call cent(er|re)|janitorial|commercial cleaning|cleaning (services|quote)|promotional products|merchant (account|services|cash)|domain (name )?(expir\w+|renewal|registration|for sale|is available)|business (loans?|funding|capital|line of credit|financing)|working capital|credit card processing|ada compliance|accessibility lawsuit|chat ?bot for your)\b`],
  ["scam_terms", "offer", 6, "Gambling, pharma or get-rich content",
    r`\b(casino|betting|gambling|viagra|cialis|crypto (airdrop|investment|trading|giveaway)|bitcoin (investment|trading|giveaway)|forex (trading|signals)|escort|porn\w*|adult (content|site|dating)|inheritance|lottery|investment opportunity|loan offer|make money (online|fast)|work from home (job|opportunity))\b`],

  // --- Software product promotions ----------------------------------------
  ["product_promo", "product", 3, "Promotes their own product",
    r`\b(introduc\w+|present\w*|announc\w+|launch\w+|try|check out|discover|meet|recommend\w*) (you to )?(our|my) (new |latest |ai |powerful |own )?(software|platform|tool|product|app|solution|saas|plugin|extension|chat ?bot|system|service|technology|crm)\b`
    + r`|\bour (software|platform|tool|product|app|solution|saas|plugin|chat ?bot|ai|technology) (helps?|lets?|allows?|enables?|can (help|save|automate|boost|increase)|will (help|save|automate|boost)|makes? it|is (designed|built|trusted|used by)|offers?|provides?|automates?|saves?|gives?)\b`
    + r`|\b(we|i|weve|ive) (have )?(built|developed|created|launched|designed|made) an? (new |ai )?[\w ]{0,30}(platform|tool|software|app|plugin|solution|saas|chat ?bot|extension) (that|which|to|for)\b`],
  ["demo_signup", "product", 2, "Pushes a demo or sign-up",
    r`\b(book|schedule|request|get|watch|see|grab) (a|an|your|the|our) (free |quick |live |personali[sz]ed |short |\d+ ?min(ute)? )*(demo|walkthrough|product tour)\b`
    + r`|\bsign(ing)? up\b.{0,30}\b(today|now|free|here|below|for free)\b`
    + r`|\b(get started|start) (today|now|for free|free)\b`
    + r`|\b(create|open) (a|your) free account\b`],
  ["ai_hype", "product", 1, "AI product language",
    r`\bai (powered|driven|based|agents?|chat ?bots?|voice (agents?|assistants?)|receptionists?|sales|sdr)\b`],

  // --- Free trials, subscriptions and promotional pricing -----------------
  ["free_trial", "pricing", 3, "Free trial or subscription offer",
    r`\b(free trial|\d+ ?day (free )?trial|trial (period|account|offer)|try (it|us|our \w+) (for )?free|free for (the first|\d+)|no credit card( required| needed)?|cancel any ?time|money back guarantee|subscription (plans?|offer|starts?|for (just|only))|subscribe (now|today|to our|here)|(monthly|annual|yearly) (plans?|subscription|packages?) (start|from|at|for)|lifetime (deal|access|license))\b`],
  ["promo_pricing", "pricing", 2, "Quotes promotional pricing",
    r`\$ ?\d+(\.\d+)? ?k? ?(per |a |each )?(mo|month|monthly|year|yr|hour|hr|week|user|seat|page|article|post|lead|link)\b`
    + r`|\b(starting|start|starts|only|just|as low as|from) (at |from )?\$ ?\d+`
    + r`|\b\d{1,3} ?% (off|discount|savings?)\b`
    + r`|\b(special|limited time|exclusive|introductory|launch|holiday|black friday|festive) (offer|discount|deal|price|pricing|promotion|promo)\b`
    + r`|\b(discount|coupon|promo) code\b`
    + r`|\b(affordable|cheap|cheapest|lowest|low cost|competitive|reasonable|unbeatable|budget friendly|pocket friendly) (price|prices|pricing|rates?|cost|costs|packages?|plans?)\b`
    + r`|\bat (a |an |very )?(affordable|low|cheap|reasonable|competitive|nominal) (price|prices|cost|rates?)\b`],

  // --- Promotional calls to action ----------------------------------------
  ["reply_optin", "cta", 3, "Asks for a reply to opt in or out",
    r`\b(reply|respond|text|write)( back)?( to (this|me|us))?( (email|message))?( with)?( a| the word)? (yes|stop|interested|info|quote|unsubscribe|remove)\b`
    + r`|\b(unsubscribe|opt ?out|remove (me|you) from)\b`
    + r`|\bif (you are|youre|this is) not (the right|the correct|interested)\b`],
  ["permission_to_send", "cta", 2, "Asks permission to send a pitch",
    r`\b(can|may|shall|should|could) (i|we) (send|share|email|forward|show|give|provide)\b`
    + r`|\b(i|we|id|wed) (can|could|would (love|like) to|love to|like to|will|be happy to|would be happy to|am happy to) (send|share|email|forward) (you |over |across )?(a |an |the |our |my |some |more )?(\w+ )?(quote|proposal|price list|pricing|portfolio|samples?|packages?|details|report|audit|plan|brochure|catalog\w*|deck|examples?|info\w*|video|mock ?up)\b`],
  ["interest_check", "cta", 2, "Sales-style interest check",
    r`\b(are|would|will) you (be )?(interested|open to|keen)\b`
    + r`|\bif (you are|youre|this is|it is|thats) (of )?(interest\w*|something)\b`
    + r`|\blet me know if (you are|youre|youd|this|that|it) (is |are |be |would be |sounds? )?(interest\w*|of interest|open)\b`
    + r`|\binterested in (learning|hearing|knowing|seeing) more\b`
    + r`|\b(worth|open to) a (quick |brief |short )?(chat|call|conversation)\b`
    + r`|\bquick question\b`],
  ["link_push", "cta", 2, "Directs you to a link or chat app",
    r`\b(click|tap|press) (here|the link|on the link|below|this link|the button)\b`
    + r`|\b(visit|check out|see|view|go to|head to) (our|my) (web ?site|site|page|portfolio|store|shop|channel|profile|demo|link|work)\b`
    + r`|\b(link|details|portfolio|samples?|website|more info\w*) (is )?(below|here|attached)\b`
    + r`|\b(contact|message|reach|ping|add|text) (me|us) (on|via|at|through) (whatsapp|telegram|skype|wechat|signal)\b`
    + r`|\bwhatsapp (me|us)\b`],
  ["sales_call", "cta", 1, "Proposes a quick sales call",
    r`\b(schedule|book|arrange|set up|hop on|jump on|have) a (quick |short |brief |free |\d+ ?min(ute)?s? |discovery |strategy |intro\w* )+(call|chat|meeting|zoom|consultation|session)\b`],

  // --- Mass-mail tone -----------------------------------------------------
  ["generic_greeting", "tone", 2, "Generic mass-mail greeting",
    r`^(dear|hello|hi|hey|greetings|good (morning|day|afternoon|evening)|attention|attn)? ?(to )?(sir|madam|sir madam|sir or madam|sirs|business owner|website owner|site owner|web ?master|owner|admin|administrator|friend|decision maker|marketing (team|manager)|sales team|ceo|founder)\b`
    + r`|\bto whom it may concern\b`
    + r`|\b(dear|hello|hi) (business|website|site|company|store) owner\b`],
  ["cold_opener", "tone", 1, "Cold-email opener",
    r`\b(hope|trust) (this|you|your|my) (email |message |note |mail )?(finds? you|is going|are doing|is treating)\b`
    + r`|\bi hope (you are|youre|all is|this) (doing )?(well|great|good|fine)\b`
    + r`|\bhope you(re| are) (doing|having)\b`
    + r`|\b(i|im) (wanted|want|am writing|writing|am reaching out|reaching out|am contacting you|contacting you|thought id|thought i would) to (reach out|introduce|share|let you know|offer|ask if|see if|tell you)\b`
    + r`|\b(reaching out|writing|contacting you|getting in touch) (to|because|as) (introduce|offer|share|see if|let you know|we|i (noticed|saw|came))\b`],
  ["hype_claims", "tone", 2, "Guarantees or credential hype",
    r`\b(guarantee[ds]?|100% (satisfaction|guarantee\w*|safe|money|risk|free|unique|white hat|manual|genuine)|risk free|no upfront|pay (only )?(after|when|on) (results?|ranking|delivery|(you are|youre) satisfied)|results? (driven|oriented|guaranteed|in \d+ days)|proven (track record|results|strategies|methods|system)|\d+ years (of )?experience|award winning|trusted by (\d+|hundreds|thousands|many|leading|over)|\d+ (happy |satisfied )?(clients|customers|businesses)|(top|best|leading|number one) (rated |ranked )?(seo|web|digital|marketing|software|app|it) (company|agency|firm|provider))\b`],

  // --- Signs of a genuine inquiry (negative weights) ----------------------
  ["client_need", "genuine", -2, "Describes a need of their own",
    r`\b(we|i|our (team|company|business|clinic|office|organi[sz]ation|firm|shop|store|staff|nonprofit|practice|school|restaurant))`
    + r` (really |currently |also |urgently |just )?`
    + r`(need|needs|are looking (for|to)|am looking (for|to)|is looking (for|to)|want|wants|would like|require|requires|are (planning|trying|hoping|struggling)|am (planning|trying|hoping|struggling)|have (a|an) (project|idea|problem|need|requirement))\b`
    + r`(?! (to )?(offer|introduce|share|present|send|show|tell|inform|partner|propose|help|invite|reach|connect|let you know|bring|publish|post|buy|purchase|place|advertise|contribute|write|submit|collaborate|talk about (our|how)|discuss (how|our)))`
    // Contractions lose their apostrophe: "I'm" → "im", "we'd" → "wed"
    + r`|\b((im|were) (looking (for|to)|trying|hoping|planning|struggling)|(id|wed) (like|love) (to (build|have|get|replace|discuss|talk|know|learn|see|move|automate|track|create|hire|work)|a|an|some|your))\b`],
  ["own_operations", "genuine", -1, "Mentions their own workflow or tools",
    r`\b(our|my) (current|existing|own|internal|staff|employees|customers|clients|patients|students|members|volunteers|inventory|orders|invoices|spreadsheets?|records|process(es)?|workflow|operations|booking\w*|scheduling|database)\b`
    + r`|\b(spreadsheets?|excel|google sheets|quickbooks|airtable|jotform|paper forms?|by hand|manual(ly)? (enter|track|process|copy)\w*)\b`],
  ["asks_for_quote", "genuine", -1, "Asks what you can do or what it costs",
    r`\b(can|could|would) you (please )?(send|give|provide|share|build|help|create|develop|make|quote|do|design|work|take)\b`
    + r`|\b(quote|estimate|proposal|pricing|cost|timeline|budget) (for|to (build|develop|create|make))\b`
    + r`|\bhow much (would|does|will|do)\b`
    + r`|\bdo you (build|work|offer|do|have|take|provide|make|develop|handle|support)\b`],
  ["similar_project", "genuine", -3, "Started from a case-study link",
    r`\binterested in discussing .{0,40}\bproject similar to\b`],
];

/** @type {ReadonlyArray<[string, string, number, string, string]>} Rules for the sender's name and company */
const SENDER_PATTERNS = [
  ["vendor_name", "sender", 1, "Name or company reads like a vendor",
    r`\b(seo|marketing|leads?|outsourc\w+|web ?design\w*|promotions?|advertising|backlinks?|ranking|infotech|softwares|pvt ltd)\b`],
];

/** @type {Readonly<Record<string, [number | null, string]>>} id => [weight, label]. A null weight means "the threshold": flags outright. */
const SIGNALS = {
  links_with_promo: [2, "Links alongside promotional language"],
  several_links: [2, "Three or more links"],
  too_many_links: [3, "More links than the form expects"],
  short_link: [3, "Shortened or tracking link"],
  repeated_message: [4, "Same message already received from another sender"],
  repeat_sender: [2, "Several messages from this sender in a day"],
  blocked_sender: [null, "Sender is on the blocklist"],
  blocked_term: [null, "Contains a blocked term"],
  // Behaviour, not content. The hidden field flags outright but never
  // discards: a password manager can fill it for a real person.
  honeypot: [null, "Hidden anti-spam field was filled in (a bot, or browser autofill)"],
  too_fast: [3, "Sent within seconds of the form opening"],
};

export class SpamRules {
  static DEFAULT_THRESHOLD = DEFAULT_THRESHOLD;
  static MAX_CREDIT = MAX_CREDIT;
  static PROMOTIONAL = PROMOTIONAL;
  static LINK_SHORTENERS = LINK_SHORTENERS;

  /**
   * Use SpamRules.defaults() or SpamRules.fromConfig().
   *
   * @param {{ threshold: number; patterns: Rule[]; senderPatterns: Rule[]; signals: Record<string, Signal>;
   *   blockedSenders: string[]; blockedTerms: string[]; maxLinks: number }} fields
   *   blockedSenders are lower-case addresses or domains; blockedTerms are normalized phrases
   */
  constructor({ threshold, patterns, senderPatterns, signals, blockedSenders, blockedTerms, maxLinks }) {
    this.threshold = threshold;
    this.patterns = patterns;
    this.senderPatterns = senderPatterns;
    this.signals = signals;
    this.blockedSenders = blockedSenders;
    this.blockedTerms = blockedTerms;
    this.maxLinks = maxLinks;
    Object.freeze(this);
  }

  static defaults() {
    return SpamRules.fromConfig({});
  }

  /** @param {Record<string, unknown>} [overrides] The `spam` key of the config */
  static fromConfig(overrides = {}) {
    const threshold = Math.max(1, toInt(overrides.threshold ?? DEFAULT_THRESHOLD));
    /** @type {Map<string, number>} */
    const weights = new Map(Object.entries(toObject(overrides.weights)).map(([id, w]) => [id, toInt(w)]));

    /** @param {ReadonlyArray<[string, string, number, string, string]>} rows */
    const build = (rows) => {
      /** @type {Rule[]} */
      const rules = [];
      for (const [id, category, defaultWeight, label, pattern] of rows) {
        const weight = weights.get(id) ?? defaultWeight;
        if (weight !== 0) {
          rules.push({ id, category, weight, label, pattern: new RegExp(pattern) });
        }
      }
      return rules;
    };

    const patterns = build(PATTERNS);
    for (const [phrase, value] of Object.entries(toObject(overrides.phrases))) {
      const normalized = normalizeText(phrase);
      const weight = toInt(value);
      if (normalized !== "" && weight !== 0) {
        patterns.push({
          id: `phrase_${normalized.replaceAll(" ", "_")}`,
          category: "custom",
          weight,
          label: `Listed phrase: ${normalized}`,
          pattern: new RegExp(String.raw`\b${escapeRegExp(normalized)}\b`),
        });
      }
    }

    /** @type {Record<string, Signal>} */
    const signals = {};
    for (const [id, [weight, label]] of Object.entries(SIGNALS)) {
      signals[id] = { weight: weights.get(id) ?? weight ?? threshold, label };
    }

    return new SpamRules({
      threshold,
      patterns,
      senderPatterns: build(SENDER_PATTERNS),
      signals,
      blockedSenders: list(overrides.blocked_senders, (s) => s.toLowerCase().replace(/^@+/, "")),
      blockedTerms: list(overrides.blocked_terms, normalizeText),
      maxLinks: Math.max(0, toInt(overrides.max_links ?? 3)),
    });
  }
}

/**
 * Trimmed, cleaned, without empties or duplicates (first one wins)
 *
 * @param {unknown} values
 * @param {(value: string) => string} clean
 * @returns {string[]}
 */
function list(values, clean) {
  /** @type {string[]} */
  const out = [];
  for (const value of toList(values)) {
    const cleaned = clean(toStr(value).trim());
    if (cleaned !== "" && !out.includes(cleaned)) {
      out.push(cleaned);
    }
  }
  return out;
}

/** @param {string} text Escapes everything a regex treats specially, like preg_quote() */
export function escapeRegExp(text) {
  return text.replace(/[\\^$.*+?()[\]{}|/-]/g, "\\$&");
}

// PHP's casts, as the config loader relies on them: (int), (string) and (array)

/** @param {unknown} value (int) $value: numbers truncate, numeric prefixes of strings count, anything else is 0 */
function toInt(value) {
  if (typeof value === "number") return Number.isFinite(value) ? Math.trunc(value) : 0;
  if (typeof value === "boolean") return value ? 1 : 0;
  if (typeof value === "string") {
    const m = /^[ \t\n\r\v\f]*[+-]?(\d+(\.\d*)?|\.\d+)([eE][+-]?\d+)?/.exec(value);
    if (!m) return 0;
    const n = Math.trunc(Number(m[0].trim()));
    return Number.isFinite(n) ? n : 0;
  }
  return 0;
}

/** @param {unknown} value */
function toStr(value) {
  if (typeof value === "string") return value;
  if (typeof value === "number") return String(value);
  if (value === true) return "1";
  return "";
}

/** @param {unknown} value (array) $value read as a list of values */
function toList(value) {
  if (value === null || value === undefined) return [];
  if (Array.isArray(value)) return value;
  if (typeof value === "object") return Object.values(value);
  return [value];
}

/**
 * (array) $value read as key => value pairs
 *
 * @param {unknown} value
 * @returns {Record<string, unknown>}
 */
function toObject(value) {
  if (value === null || value === undefined) return {};
  if (typeof value === "object") return /** @type {Record<string, unknown>} */ (value);
  return { 0: value };
}
