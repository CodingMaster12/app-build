# Design system: "The game sheet"

**Idea.** The official scoresheet is the one document in hockey everyone accepts. Dueline borrows its ruled boxes, stamped numbers and signatures, and the ice itself for one signature element.

**Signature: the rink bar.** Collection progress is a rink seen from above. The puck sits at the share of money collected. The red centre line is half; the blue lines sit at 37.5% and 62.5%, close to a real rink. The bar has a text label, so it never carries meaning alone. Used once per page at most.

| Token | Value | Use |
|---|---|---|
| ice | #F3F7FA | Page |
| sheet | #FFFFFF | Boxes |
| ink | #0E2233 | Text, puck |
| slate | #4C6072 | Secondary text |
| rule | #C9D6E0 | Lines |
| blue line | #1A56B0 | Actions, links |
| red line | #C4222F | Overdue, errors, centre line only |
| signed green | #17704A | Reconciled, approved |
| tape yellow | #F6D54A | "Needs your decision" |

**Type.** Barlow Condensed 600–700 for titles and money; Barlow 400–600 for everything else. Tabular figures for all money. Self-hosted.

**Layout.** Ruled sheets joined edge to edge, 4 px corners, no drop shadows, no gradients. Labels sit in the top-left of a box like a form. Left navigation on desktop; a scrolling strip on phones.

**Voice.** Plain and specific. Say "Record payment", never "Submit". Errors say what to do. A late family is "behind by $150", never "delinquent".

**Accessibility.** WCAG 2.2 AA contrast; 44 px targets on phones; visible focus; status never by colour alone; reduced motion respected; print styles for statements.
