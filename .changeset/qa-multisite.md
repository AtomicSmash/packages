---
"@atomicsmash/qa": minor
---

Support WordPress multisite: list the network's sites in `qa/qa.config.ts` `sites` (a path for subdirectory sites, or a URL per environment for subdomain and mapped-domain sites), set the site journeys run on by default with `defaultSite`, run journeys elsewhere with `sites: ["shop"]` or `sites: "all"`, and filter with `--site` on `run` and `inspect`. Paths in `visit()` and `expect.url()` are relative to the site, logged-in journeys log in on each site, and reports record the `site` each journey ran on. Reports also group failed results into `issues`, so the same failure across sites or browsers is triaged and printed once.
