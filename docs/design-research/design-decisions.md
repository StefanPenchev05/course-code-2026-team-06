# Implementation decisions

| Evidence | Decision | Check |
| --- | --- | --- |
| [Preply search](https://preply.com/en/online/english-tutors) aligns identity, pitch, evidence and actions, with a narrower schedule preview | Use bounded comparison rows and one adjacent schedule. Show one preview at a time to bound availability reads. Use initials from the returned name and one clear next action | Compare one and several matches. A preview must identify its tutor, handle failure and disappear with that match |
| Preply combines course scoping and [returning learner scheduling](https://help.preply.com/en/articles/13924649-how-to-schedule-a-lesson) in separate destinations | Combine shortcuts to real program subjects and the next sessions on Tutti home. Preserve full destinations. Explain program scope during discovery | Check a new account, a pending student, one upcoming booking and a longer subject list. Never label a slice as a total |
| [Preply profile](https://preply.com/en/tutor/6240150) keeps action and evidence together | Pair biography with live availability. A mobile action can jump to times without covering input. The request keeps identity and replaces the time picker visually | Revisit the subject results, select a different time and verify the note survives. Confirm focus after submission |
| [Calendly hours](https://calendly.com/help/how-to-set-your-availability) distinguishes recurrence and individual dates | Keep the local teaching navigation visible while editing a schedule. Group actions with the affected interval. Retain the calendar for spatial inspection | Exercise overlapping, protected and skipped times. Use the existing time zone logic |
| [Linear Inbox](https://linear.app/docs/inbox) combines persistent context and focused records | Show the registration queue beside the queue selector. Open only one queue or case at a time. Do not fetch five queues for counters | Switch work types, then return from a detail with filters intact. Test foreign faculty refusal |
| Public narrow screens reduce controls and keep actions near the relevant person | Stack related content, allow labels to wrap, use a compact local navigation and maintain keyboard order | Inspect desktop and phone layouts in light and dark. Test long subject names, keyboard navigation and zoom-width layouts |

## How apple-design applies

Use the system type stack, a compact hierarchy and aligned metadata. Separate meaningful groups with contrast and one surface per task. Keep Tutti’s own landscape and palette for recognition. Give controls immediate pressed and focus feedback. Keep the account menu anchored to its trigger, respect Escape, avoid motion that delays selection and preserve disclosure direction with reduced motion. Prefer native controls for forms and disclosures. Keep the user’s place while background updates arrive. Provide text for statuses and accessible names for icons.

These are adaptation hypotheses. Browser checks establish layout and functionality. Validation with learners and faculty would still be needed to measure task time or satisfaction.
