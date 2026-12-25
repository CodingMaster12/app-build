"""Single source for the opportunity list. Run: python3 score.py  -> writes the two .md files."""
W=[("Demand",20),("Willingness to pay",15),("Competitive opportunity",15),("Ease of development",15),("Low operational complexity",10),("Acquisition",10),("Recurring revenue",10),("Free-infrastructure fit",5)]
F="Customer|Problem|Competitors|Differentiation|Pricing|Difficulty|Data and APIs|Acquisition|Main risks".split("|")
I=[
("Team treasurer ledger for Canadian minor hockey and ringette","Volunteer treasurer of a team that holds its own funds|Collects e-Transfers, tracks who owes, proves spending to parents and the association in a spreadsheet|FlipGive Budget, BenchApp, MoneyMinder, Etsy sheets|Bank-CSV e-Transfer matching, parent budget vote, two-person approval, reconciled monthly statement|$39 per team per season; association plan|Medium|User's own bank CSV; no API|Association policy pages, template searches, associations|Free rivals, seasonality, treasurer turnover",[16,10,11,12,9,8,6,5]),
("Association oversight console for team accounts","Treasurer of a minor sports association|Cannot see whether 20–60 teams have approved, reconciled budgets|RAMP, TeamLinkt, spreadsheets|Oversight without holding money or family data|$349 per season|Medium|Team-entered data|Direct outreach|Committee sales, needs team adoption first",[14,12,12,10,8,5,8,5]),
("Season-end surplus and refund calculator for travel teams","Treasurer closing a season|Splitting surplus fairly after uneven payments|Spreadsheets|Handles overrides and credits|$9 once|Easy|None|Search|One-time use",[8,6,11,14,10,5,1,5]),
("Tryout-to-commitment cost disclosure page","Rep-team managers|Families commit before knowing the full cost|PDFs|Scenario-based cost page before tryouts|$19 per season|Easy|None|Clubs|Managers may avoid disclosure",[9,5,12,14,9,5,4,5]),
("Booster-club reimbursement approvals","School booster clubs|Receipts and dual approval by email|MoneyMinder, Crowded|Two-signer queue only|$10/mo|Medium|Receipt files|PTA networks|US market, incumbent adding the same",[12,9,7,11,8,6,8,4]),
("Lesson-credit ledger for solo music and sport instructors","Solo instructor with prepaid packages|Disputes over remaining lessons|TutorBird, Teachworks|Client-visible balance only|$7/mo|Medium|None|Instructor groups|Well-rated incumbents",[13,11,6,12,8,6,9,5]),
("No-show deposit tracker for independent swim instructors","Private swim instructors|Cancellations and make-up slots|Jackrabbit-type suites, TutorBird|Make-up token rules|$9/mo|Medium|Calendar|Instagram, pools|Small niche, minors' data",[10,10,9,11,7,5,8,5]),
("Personal-trainer payment and adherence nudges by link","Trainers with under 10 clients|Tier jumps in coaching suites|Trainerize, TrueCoach|No client app, link only|$9/mo|Medium|None|Trainer forums|Crowded",[13,12,5,11,7,5,9,5]),
("Fixed-price office step challenge without wearables","HR lead at a 10–50 person firm|Per-seat tools and app installs|YuMuuv, MoveZenGo, MoveSpring|Manual or screenshot entry, one price|$79 per event|Medium|None at first|Search, HR groups|Cheating, health data, integrations expected",[12,11,7,11,7,5,4,5]),
("Run-club attendance and waiver log","Volunteer run-club lead|Who came, who signed|Heylo, Strava clubs|QR check-in, no payments|$8/mo|Easy|None|Clubs|Low budgets, liability",[10,5,8,13,7,6,7,5]),
("Classroom economy for Canadian Grade 4–8 teachers","Teachers|Paper money systems are laborious|ClassBank, Banqer|Canadian taxes and curriculum|$49/yr|Medium|Curriculum text|Teacher groups|Free rival, children's data",[14,6,4,10,5,7,8,5]),
("Reverse-budget simulator for students leaving home","Grade 12 and first-year students|Cannot picture monthly costs|Bank calculators, Banzai|City-specific rent choices|School licence $199/yr|Medium|CMHC, StatCan|Counsellors|Free rivals, slow school sales",[12,5,6,11,8,4,6,5]),
("Student-loan grace-period planner for Canadian graduates","New graduates|Repayment assistance and grace rules|Government estimator|Decision timeline|$12 once|Medium|Government rules|Search|Advice liability, one-time",[12,4,8,10,6,7,1,5]),
("HST and CPP set-aside coach for first-year freelancers","New Canadian freelancers|Surprise tax bill|QuickBooks, Wave, FreshBooks|Per-deposit set-aside only|$5/mo|Medium|CRA rates|Search|Yearly rule changes, strong incumbents",[14,9,6,10,6,6,8,5]),
("Practice exams for the Canadian Securities Course","Finance career entrants|Passing on first attempt|Udemy sets, CSI, free bank|Error-pattern drills|$49 once|Hard (content)|Original question writing|Search, finance clubs|Accuracy and IP burden, crowded",[14,12,4,6,5,7,2,5]),
("Commitment contracts for thesis writers","Graduate students|Procrastination|Beeminder, stickK, Focusmate|Supervisor-visible milestones|$6/mo|Medium|None|Grad groups|Holding stakes is regulated and disliked",[10,6,6,11,6,5,6,5]),
("Study-block accountability pods for one program cohort","University cohorts|Isolation|Focusmate, Discord|Same-course matching|$4/mo|Medium|None|Campus|Needs liquidity",[11,4,5,10,6,6,6,4]),
("Chore-to-savings ledger with no card","Parents of ages 6–12|Card apps cost monthly|Greenlight, BusyKid|No money held|$19/yr|Easy|None|Parent groups|Low retention, children's data",[12,6,5,13,6,5,6,5]),
("Shared-cottage expense and booking ledger","Siblings co-owning a cottage|Fair cost and use splitting|Splitwise, spreadsheets|Ownership-share rules|$59/yr|Medium|None|Search|Small, slow growth",[10,10,10,11,9,4,9,5]),
("Condo and co-op bike-room and locker billing","Small self-managed condos|Tracking small fees|Condo suites|Only small recurring fees|$15/mo|Medium|None|Direct|Hard to reach buyers",[7,8,9,11,7,3,9,5]),
("Dance-competition cost tracker for studio families","Dance parents and studios|Surprise costume and entry fees|Studio suites|Cost calendar per dancer|$19 per season|Medium|Studio-entered|Studios|Studios own billing",[11,7,9,11,8,5,6,5]),
("Fundraiser profit truth-teller for school councils","Parent councils|Fundraisers with poor hourly return|Spreadsheets|Return per volunteer hour|$29/yr|Easy|None|Council networks|Nice-to-have",[8,5,11,14,9,5,6,5]),
("Loss-aversion gym pact for two friends","Gym beginners|Quitting|Forfeit, stickK|Pairs, no money|$3/mo|Easy|None|TikTok|Low payment, churn",[10,3,5,13,8,5,5,5]),
("Micro-grant and scholarship deadline tracker, Ontario","Grade 12 students|Missed deadlines|Free databases|Effort-to-value ranking|$15/yr|Hard (data)|Manual listings; no scraping|Schools|Data upkeep, free rivals",[13,4,5,7,3,7,3,5]),
]
for n,f,s in I:
    assert len(f.split("|"))==9,n; assert len(s)==8 and all(x<=w for x,(_,w) in zip(s,W)),n
r=sorted(I,key=lambda i:-sum(i[2]))
o="# Opportunities (%d)\n\nCompetitor names come from `../01_MARKET_RESEARCH`. Prices, differentiation and risks are HYPOTHESIS. Ordered by score.\n"%len(I)
for k,(n,f,s) in enumerate(r,1):
    o+=f"\n## {k}. {n} ({sum(s)}/100)\n"+"".join(f"- **{a}:** {b}\n" for a,b in zip(F,f.split("|")))
open("01_OPPORTUNITIES.md","w").write(o)
o="# Scoring matrix\n\nGenerated by `score.py`. Scores are my judgement on the evidence, not measurements. A gap under about 5 points is not meaningful.\n\n| Rank | Opportunity | "+" | ".join(f"{a} /{w}" for a,w in W)+" | Total |\n|"+"---|"*11+"\n"
for k,(n,f,s) in enumerate(r,1): o+=f"| {k} | {n} | "+" | ".join(map(str,s))+f" | **{sum(s)}** |\n"
open("02_SCORING_MATRIX.md","w").write(o); print(o)
