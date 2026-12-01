# Visual-first review

Fictional sample API fixtures, with every external browser request blocked. These are not live client data or live verification. Each pair links to the original unscaled app captures.

| Page | 1440px comparison | 390px comparison |
| --- | --- | --- |
| Home | [Before / after](compare-Home-1440.jpg) ([before](before-Home-1440.png), [after](after-Home-1440.png)) | [Before / after](compare-Home-390.jpg) ([before](before-Home-390.png), [after](after-Home-390.png)) |
| Winners | [Before / after](compare-Winners-1440.jpg) ([before](before-Winners-1440.png), [after](after-Winners-1440.png)) | [Before / after](compare-Winners-390.jpg) ([before](before-Winners-390.png), [after](after-Winners-390.png)) |
| CreativeDetail | [Before / after](compare-CreativeDetail-1440.jpg) ([before](before-CreativeDetail-1440.png), [after](after-CreativeDetail-1440.png)) | [Before / after](compare-CreativeDetail-390.jpg) ([before](before-CreativeDetail-390.png), [after](after-CreativeDetail-390.png)) |
| Territories | [Before / after](compare-Territories-1440.jpg) ([before](before-Territories-1440.png), [after](after-Territories-1440.png)) | [Before / after](compare-Territories-390.jpg) ([before](before-Territories-390.png), [after](after-Territories-390.png)) |
| Patterns | [Before / after](compare-Patterns-1440.jpg) ([before](before-Patterns-1440.png), [after](after-Patterns-1440.png)) | [Before / after](compare-Patterns-390.jpg) ([before](before-Patterns-390.png), [after](after-Patterns-390.png)) |
| Competitors | [Before / after](compare-Competitors-1440.jpg) ([before](before-Competitors-1440.png), [after](after-Competitors-1440.png)) | [Before / after](compare-Competitors-390.jpg) ([before](before-Competitors-390.png), [after](after-Competitors-390.png)) |
| CustomerVoice | [Before / after](compare-CustomerVoice-1440.jpg) ([before](before-CustomerVoice-1440.png), [after](after-CustomerVoice-1440.png)) | [Before / after](compare-CustomerVoice-390.jpg) ([before](before-CustomerVoice-390.png), [after](after-CustomerVoice-390.png)) |
| Portfolio | [Before / after](compare-Portfolio-1440.jpg) ([before](before-Portfolio-1440.png), [after](after-Portfolio-1440.png)) | [Before / after](compare-Portfolio-390.jpg) ([before](before-Portfolio-390.png), [after](after-Portfolio-390.png)) |
| Briefs | [Before / after](compare-Briefs-1440.jpg) ([before](before-Briefs-1440.png), [after](after-Briefs-1440.png)) | [Before / after](compare-Briefs-390.jpg) ([before](before-Briefs-390.png), [after](after-Briefs-390.png)) |
| DataSources | [Before / after](compare-DataSources-1440.jpg) ([before](before-DataSources-1440.png), [after](after-DataSources-1440.png)) | [Before / after](compare-DataSources-390.jpg) ([before](before-DataSources-390.png), [after](after-DataSources-390.png)) |

Verification: [viewport audit](after-audit.json), [interaction audit](interactions.json). No page errors or external requests.

Differences retained:

- New section contents/order follow the latest visual-first request, superseding the older static content. Shared Exter headers, colours, spacing and shapes remain.
- Unassessed territory win rates stay out of the scatter plot; their territories remain keyboard-selectable. No zeroes are invented.
- Creator Sales Signal, post previews and customer quotes appear only when supplied. Missing previews have one short line.
- Sparklines use the two actual comparable windows when available, without fabricating a longer history.
- Media coverage is explicitly the overall retained-media denominator. Sources without a measured denominator do not get a percentage.
- Setup forms, budgets, safe errors, full scores and provenance remain in panels. Existing account scopes and validation gates stay in force.
- A priority with only competitor usage shows one bar; your unknown share is omitted.

Sections: source facts and public dates are **Real data** when saved; counts/shares/charts are **Compute now** using existing helpers; missing measurements, unreleased predictions and absent previews remain **Unavailable**. All values in these images are labelled Sample.
