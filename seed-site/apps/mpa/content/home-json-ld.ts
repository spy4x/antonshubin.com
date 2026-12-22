import { AUTHOR_URL } from "../brand.ts"
import { PERSON_JSON_LD } from "../site.tsx"
import { HOME_INTRO, HOME_TITLE } from "./home.ts"

export const EMAIL = `hi@antonshubin.com`
const COMPANY_ID = `https://neatsoft.dev/#org`

/** What the site says about itself on every page. */
const SITE_DESCRIPTION =
  `I'm a senior full-stack engineer and tech lead. I build and run SaaS products end to end, and you own the code, the servers and the keys from day one.`

const KNOWS_ABOUT = [
  `Software Architecture`,
  `SaaS Development`,
  `Backend Engineering`,
  `AI Integration`,
  `MCP`,
  `Self-hosted AI Infrastructure`,
  `Cloud Infrastructure`,
  `Platform Engineering`,
  `Infrastructure as Code`,
  `Production Operations`,
  `Observability`,
  `Backup and Disaster Recovery`,
  `Identity and Access Management`,
  `Cloud Cost Optimization`,
  `Linux`,
  `Docker Compose`,
  `Traefik`,
  `Deno`,
  `PostgreSQL`,
  `System Design`,
  `System Performance Optimization`,
  `Technical Leadership`,
  `Architecture Audit`,
  `MCP Server Development`,
  `Founder Advisory`,
  `Codebase Review`,
  `Tech Debt Remediation`,
]

/**
 * The structured data every page of antonshubin.com carries, as it has always published it: the
 * person, the company and the site. No review or rating of Anton's own work: a search engine
 * treats that as self-serving.
 */
export const SITE_JSON_LD: readonly unknown[] = [
  {
    ...PERSON_JSON_LD,
    alternateName: `spy4x`,
    givenName: `Anton`,
    familyName: `Shubin`,
    description:
      `${HOME_INTRO} I work fixed price when the scope is fixed and hourly when it's open-ended.`,
    // The profile page, not the offer page.
    url: `${AUTHOR_URL}/about`,
    image: `${AUTHOR_URL}/img/photo-big.webp`,
    email: `mailto:${EMAIL}`,
    contactPoint: {
      "@type": `ContactPoint`,
      contactType: `sales`,
      email: EMAIL,
      url: `${AUTHOR_URL}/book`,
      availableLanguage: [`en`, `ru`],
    },
    knowsLanguage: [`en`, `ru`],
    knowsAbout: KNOWS_ABOUT,
    award: [`Upwork Expert-Vetted`, `Upwork 100% Job Success`],
    homeLocation: { "@type": `Place`, name: `Singapore` },
    // A Role node, so the company can sit behind a position: Anton is co-founder and CEO.
    worksFor: {
      "@type": `Role`,
      roleName: `Co-Founder and CEO`,
      worksFor: { "@id": COMPANY_ID },
    },
  },
  {
    "@type": `Organization`,
    "@id": COMPANY_ID,
    name: `NeatSoft PTE LTD`,
    url: `https://neatsoft.dev`,
    // Both founders, as neatsoft.dev lists them.
    founder: [
      { "@id": PERSON_JSON_LD["@id"] },
      { "@type": `Person`, name: `Michael Distel`, url: `https://michaeldistel.com/` },
    ],
    identifier: { "@type": `PropertyValue`, propertyID: `UEN`, value: `202300222R` },
  },
  {
    "@type": `WebSite`,
    "@id": `${AUTHOR_URL}/#website`,
    url: AUTHOR_URL,
    // The short name Google shows above a result.
    name: `Anton Shubin`,
    alternateName: `antonshubin.com`,
    description: SITE_DESCRIPTION,
    inLanguage: `en-US`,
    publisher: { "@id": PERSON_JSON_LD["@id"] },
  },
]

/** The home page's structured data: {@link SITE_JSON_LD} and the page. */
export const HOME_JSON_LD: readonly unknown[] = [
  ...SITE_JSON_LD,
  {
    "@type": `WebPage`,
    "@id": `${AUTHOR_URL}/#webpage`,
    url: `${AUTHOR_URL}/`,
    name: HOME_TITLE,
    about: { "@id": PERSON_JSON_LD["@id"] },
    isPartOf: { "@id": `${AUTHOR_URL}/#website` },
  },
]
