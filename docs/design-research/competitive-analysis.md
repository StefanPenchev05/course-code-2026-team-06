# Six products, three decisions

Reviewed 13 December 2026. The decisions are how to compare peers, how to reserve time and how to process a queue. I read public pages and official help, then inspected Chromium renders at 1280 × 860 and 390 × 860 CSS pixels for Preply and Tutorful. Those widths show reflow, not native touch behavior. Calendly and Linear evidence comes from their guides and embedded product imagery. No authenticated competitor session or payment was attempted. Strengths and trade-offs below are design judgments, not measured conversion results.

## Preply

**Observed.** The [English directory](https://preply.com/en/online/english-tutors) starts with navigation, a subject prompt and guided matching. Below that, two bands of filters precede repeated results. At 1280 px about two thirds of the results area held tutor rows and the remainder held a preview. Identity, teaching focus and a truncated pitch sat together. Reviews, lesson data and the booking action aligned for comparison. The preview linked to schedule and profile. At 390 px the header collapsed, filters became a short toolbar, and identity, metrics and a prominent action stacked in each row. The [public profile inspected](https://preply.com/en/tutor/6240150) used a wider story column with biography and qualifications and a narrower action panel that stayed in view. On the phone, booking stayed at the bottom.

**Documented.** [Trial booking](https://help.preply.com/en/articles/4179487-how-to-book-a-trial-lesson) starts from a profile and asks for length and an available time before checkout. Returning students start from My lessons on web or Schedule on the app’s bottom bar in the [scheduling guide](https://help.preply.com/en/articles/13924649-how-to-schedule-a-lesson). The [confirmation guide](https://help.preply.com/en/articles/4179402-how-to-confirm-a-lesson) places secondary actions on the relevant lesson. The [tutor calendar](https://help.preply.com/en/articles/4175340-how-to-use-preply-calendar-and-connect-google-calendar) separates private planning from student-visible times.

**Assessment.** This is the best evidence for continuity from search to the next lesson. A secondary column earns its width by answering a booking question. The long pitch, sales prompts and extensive filtering delay comparison for students who already know their course.

## Tutorful

**Observed.** On the [maths entry page](https://tutorful.co.uk/search/maths) a full navigation bar, subject-specific heading and one discovery action sit above a moving strip of tutor summaries. Large subject artwork occupies the other half. At phone width a menu replaces the links and the artwork moves below the action. An indexed [request guide for tutors](https://support.tutorful.co.uk/hc/en-us/articles/360014108879-For-Tutors-Lesson-requests-from-Students) describes the learner’s introduction with the request. The live guide redirected to a knowledge base, so the current private request controls were not verified.

**Assessment.** A known subject makes the next action clear. The promotional area consumes most of a screen and the sampled strip even showed another subject. Retain the course context and learner note, omit rotating promotion. Search filters, private dashboards and the final booking interaction were not visible on the landing page.

## Wyzant

**Observed in indexed public content.** The [math directory](https://www.wyzant.com/Math_tutors.aspx) moves from a matching prompt to repeated tutor entries. It pairs subject-specific explanations and profile links with ratings, hours, response times, review excerpts and occasional near-term booking labels. The contrast between a short comparable fact and a longer academic explanation is useful.

**Assessment.** A matching offering is more informative than a generic biography. Many competing metrics can obscure it. The direct browser encountered an access challenge. Exact columns, spacing, mobile behavior, private navigation, filtering and checkout were not verified. Tutti cannot substantiate reply speeds or show public review text.

## Superprof

**Observed in indexed public content.** The [mathematics page](https://www.superprof.com/lessons/mathematics/united-states/) frames discovery by subject and lesson location. Linked teacher summaries combine location, remote or in-person delivery, ratings, a pitch and rate. The subject is established before browsing people.

**Assessment.** Scoping the catalog first saves a choice per result. Location, price and promotional distinctions make these summaries comparatively busy. Mode in Tutti belongs to an interval, so it belongs next to actual times. Direct browser access returned 403. No inference about exact breakpoints, visual spacing, account dashboards, final booking or ranking algorithm is used.

## Calendly

**Documented.** The [availability guide](https://calendly.com/help/how-to-set-your-availability) separates schedule selection, repeated weekly intervals in a list, calendar-based planning and specific dates. It supplies separate desktop and mobile instructions. The [availability demonstration](https://calendly.com/scheduling/availability) groups general hours and adjustments separately from connected calendars and limits.

**Assessment.** A weekly pattern is easier to compare as weekday rows than as dozens of generated dates. A calendar is useful for checking concrete conflicts. The schedule hierarchy and calendar integrations would add unsupported choices here. The help site collapsed navigation at phone width. That is not evidence for the authenticated editor’s breakpoint. People discovery and tutor profiles are outside this workflow.

## Linear

**Documented and pictured.** The [Inbox guide](https://linear.app/docs/inbox) shows a sidebar destination, priority grouping and compact rows that open a focused issue view. [Triage](https://linear.app/docs/triage) shows incoming work scoped to a team, small identifying details alongside titles and decisions after opening an item. Closely spaced rows leave space for the actual case. There is no comparable booking flow.

**Assessment.** Persistent queue context reduces trips to an index. Automated priority, shortcuts and bulk actions would imply unsupported policy decisions. Linear’s documentation navigation collapsed at phone width. Tutti’s compact mobile queue switcher is an adaptation, not a claim about Linear’s app.

See [selection](reference-selection.md), [navigation](information-architecture.md), [screen contracts](screen-mapping.md) and [implementation decisions](design-decisions.md).
