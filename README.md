# NICU fluid calculator

Responsive prototype for dietitians, nurse practitioners, and neonatologists to review continuous infusion orders and explore rate changes. Pharmacy and neonatology review is pending; passing software tests is not clinical validation.

## Run locally

Requires Node.js 20 or newer. No dependencies to install.

```sh
npm start
```

Open http://127.0.0.1:4173. Use `PORT=3000 npm start` to choose another port.

```sh
npm test
```

The application lives in `nicu-calculator/dist/` and can be served by any static web host. `nicu-calculator/.openai/hosting.json` contains the Sites deployment configuration.

## Behavior

- Clinician-entered dosing weight in kg, shared across all rows.
- Continuous fluids, including PN/TPN, with rates entered in mL/hr.
- Volume (mL/kg/day), GIR (mg/kg/min), and sodium (mEq/kg/day), per fluid and in total.
- TPN sodium: prescribed mEq/kg/day with ordered volume in mL/kg/day, or mEq/100 mL of the infused solution. Other fluids use mEq/100 mL.
- Ordered volume is used only for the prescribed-dose TPN method and never sets the running rate.
- Results represent 24 hours at current rates. Rate edits immediately recalculate delivery without changing prescription inputs. No historical or time-segment accounting.
- Explicit zeros for absent glucose/sodium. Incomplete or invalid rows withhold totals. Changing fluid type or sodium units clears the sodium value to avoid reinterpreting it in different units.
- Add/remove fluids, clear all, and undo the last removal/reset/example load. The optional example is fictional.
- State exists only in page memory. No data submission endpoints, accounts, cookies, browser storage, or patient identifiers. Reloading/closing resets the calculator. Google Fonts supplies fonts with local fallbacks; input data is never included in font requests.

## Calculation contract for clinical review

Let `W` = dosing weight (kg), `R` = rate (mL/hr), `D` = dextrose (%; grams per 100 mL), `V` = delivered volume (mL/kg/day).

| Output | Equation |
| --- | --- |
| Volume | `V = R × 24 ÷ W` |
| GIR | `D × R ÷ (6 × W)` |
| Sodium, concentration method | `(mEq/100 mL) × V ÷ 100` |
| Sodium, prescribed TPN method | `(prescribed mEq/kg/day) × V ÷ (ordered TPN mL/kg/day)` |

GIR source: [UCSF Intensive Care Nursery House Staff Manual, Neonatal Hypoglycemia, page 154](https://www.ucsfbenioffchildrens.org/-/media/project/ucsf/ucsf-bch/pdf/manuals/52_hypoglycemia.pdf?rev=8f7e68b14954452b88aafa6fb0981917). This supports the GIR arithmetic, not validation of this application. Sodium calculations are dimensional conversions based on the clarified workflow. The TPN prescription must use the same dosing weight as this calculator. Enter total sodium from all sodium-containing components of each infused solution.

Clinical reviewers should confirm the input meanings match institutional PN ordering conventions, especially the final infused dextrose concentration and sodium amount, ordered PN volume denominator, and shared dosing weight. No target ranges or treatment recommendations are included.

Totals use unrounded values and display two decimal places. Positive values below 0.005 display `<0.01`. Nonfinite results are withheld. Tests cover independent GIR arithmetic, TPN rate changes, concentration sodium, multiple-fluid totals, explicit zero, missing values, invalid inputs, overflow, and display precision.

## Verification and publication

Nine automated calculation tests pass. Chrome desktop checks confirmed initial rendering, example totals, live TPN rate changes with prescription inputs preserved, withholding incomplete totals, adding/removing/undoing a fluid, and clearing state on reload. The phone layout is implemented but still needs device testing; the available mobile emulation preview had an unresolved magnification issue.

No source has been uploaded or deployed. A private Sites project was registered, but automatic approval review blocked the source upload because the request authorized building the calculator rather than sharing its source with that external destination. Publishing requires explicit user approval. Local operation does not require Sites.

### Fictional example

At a 1.2 kg dosing weight:

| Fluid | Rate | Dextrose | Sodium input | Ordered TPN volume |
| --- | --- | --- | --- | --- |
| TPN | 6 mL/hr | 12.5% | 3 mEq/kg/day | 120 mL/kg/day |
| Other fluid | 0.5 mL/hr | 5% | 2 mEq/100 mL | Not used |

Totals: 130.00 mL/kg/day, 10.76 mg/kg/min GIR, and 3.20 mEq/kg/day sodium. Changing only TPN to 3 mL/hr yields 70.00 mL/kg/day, 5.56 mg/kg/min GIR, and 1.70 mEq/kg/day sodium. The prescription remains 3 mEq/kg/day at 120 mL/kg/day.
