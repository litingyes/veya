---
layout: home
title: Agent development environment
hero:
  name: Veya
  text: Software that can explain itself to agents.
  tagline: Your agent wrote the screen. This is how it finds out what the screen does. v0.1 pre-release.
  actions:
    - theme: brand
      text: Get started
      link: /guide/getting-started
    - theme: alt
      text: Why the app is the runtime
      link: /rfc/0001-app-as-runtime
features:
  - title: Runtime first
    details: The application as it runs is the subject. Veya reads the live page, not a source tree and not a screenshot.
    link: /guide/what-is-veya
    linkText: What Veya is
  - title: Source-linked evidence
    details: Components, state, requests and errors carry the file and line that produced them, so an agent can go straight to the fix.
    link: /guide/instrument-your-app
    linkText: Instrument an app
  - title: Deterministic signals
    details: Rules R001–R009 turn evidence into findings with a trace, component, request or artefact attached. No model in the loop.
    link: /guide/signals
    linkText: Read the rules
  - title: Reference comparison
    details: Compare the live page with a reference build at the same viewport — design tokens, computed CSS, geometry and optional text, with source locations and screenshots. Numeric, not a pixel score.
    link: /guide/mcp
    linkText: Compare a page
  - title: Agent-native MCP
    details: Eleven tools over Streamable HTTP at 127.0.0.1:7317/mcp. Any MCP client can read a budgeted brief, inspect, trace, evaluate, compare and act on the running app.
    link: /guide/mcp
    linkText: Connect an agent
---
