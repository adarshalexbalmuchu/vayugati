# Road silt and moisture: primary field and laboratory protocol (draft v1, 14 Nov 2026)

One primary protocol, built on US EPA AP-42 Appendices C.1 (collection) and C.2 (laboratory), which were read in full for this document. It is a plan, not a record of work done; nothing has been collected. Companion files: `experiments/field_protocol/silt_bases.py` (the arithmetic, 5 tests) and the two record templates in `experiments/field_protocol/templates/`. Written for the field team and for BCCL/CMPDI laboratory staff.

## 0. Rules this protocol enforces

1. **Only silt determined by this protocol (S_AP42) may be used in AP-42 Eq 1a.** Historical Indian silt values (Mandal 2012: 10.6 to 18.2% on haul roads; Chaulya 2002: 29 to 34.5%) are **not interchangeable** with AP-42 silt: their sampling bases are different or undocumented. They are used as context only, **unless a paired comparison on Nichitpur material demonstrates comparability**, and then only for this material.
2. **Everything is preserved:** original (field) sample mass, every split mass, oven-dry mass, every sieve mass and every size fraction, kept in labelled bags until the project ends. Moisture is recorded separately from silt, on its own sheet fields.
3. **Three silt bases are always computed from the same sieve analysis** (section 4); the primary one is S_AP42.

## 1. Collection (AP-42 C.1, with our additions marked +)

| Step | Instruction |
|---|---|
| Sampling units | One composite per **0.8 km** of road segment (AP-42: one sample per 0.8 km; for roads longer than 4.8 km a composite of at least 3 increments per 4.8 km). For the roughly 2.8 km Nichitpur-to-Bansjora route this is **4 composites per round plus 1 composite at the section where the PM10 pair stands = 5 composites a round**. A composite is built from **at least 3 increments** (random positions within the segment) |
| Increment | Mark a **0.3 m wide strip across the wheel track** (string; no chalk or anything that adds fines). Remove the **loose surface material** from the hard base with a whisk broom and dustpan, slowly, **without abrading the base**; wheel-track material only (not berms or the centre mound). Into a labelled 19 L bucket with a sealable liner. A spotter watches traffic |
| Sample size | Uncontrolled surface: gross sample **5 to 23 kg** if there is that much loose material; **never less than 400 g** for silt and moisture. If the surface is graded or compacted and little loose material exists, take what there is from additional increments, and record the mass and the area swept |
| Field record (sheet fields in the template) | date and time; GPS position; segment ID; strip length and width and area swept; gross wet mass (field balance, 0.1 g or better); **time of the last water pass and the last rain**; vehicles in the last hour; weather; photographs; collector. + Add the road class (haul, transport, communication) |
| Moisture sample | **Separate from the silt composite**, taken at the same point before mixing: about 100 to 400 g from the top 1 cm, into a pre-weighed sealable tin, closed at once. (AP-42 uses one sample for both; we split them so the moisture value is not changed by riffle splitting or standing) |
| Handling | Seal, label, keep out of sun; to the laboratory the same day, weigh within 24 h |

## 2. Laboratory (AP-42 C.2)

1. **Weigh the gross wet sample** (tared container). Record balance make, capacity, smallest division and calibration date.
2. **Split** with a riffle (slot width at least 3 times the largest aggregate; never shovel or dribble into the riffle) down to a **laboratory sample of 400 to 1,600 g** (AP-42; 100 to 300 g only if 90% passes 2.36 mm). **Record each split mass and the total.** + Do **not** discard anything: the rejected splits are bagged and labelled. (AP-42 handles oversize above 3/8 in only when coning and quartering; we use the riffle so the coarse material stays in the sample.)
3. **Moisture and drying** (AP-42 C.2.2): weigh the laboratory sample in its tared container; dry at about **110 °C**, recording oven temperature; AP-42 says to dry overnight, **but only 1.5 hours for materials containing coal or hydrated minerals**, which applies to coal-bearing road dust. Moisture = (initial mass − dry mass) / initial mass × 100 (wet basis; the dry-basis value is also recorded). + On **1 sample in 10**, continue drying and weigh again at 3 h and after overnight, to document whether 1.5 h is complete for this material.
4. **Dry sieving (AP-42 C.2.3).** Stack (20 cm diameter sieves): **9.5 mm (3/8 in), 4.00 mm, 2.00 mm, 850 µm (No. 20, mandatory in AP-42), 425 µm, 150 µm, 106 µm, 75 µm (No. 200, mandatory), pan**. (AP-42 recommends 3/8 in, No. 4, No. 40, No. 100, No. 140, No. 200 and the pan and allows variation except No. 20 and No. 200; the 4.00 mm and 2.00 mm sieves are added so that the other two silt bases follow from the same run. If the shaker cannot hold all of them, run two stacks in sequence and record both.) Weigh each sieve and the pan (tare), put the whole dry laboratory sample on the top sieve, **shake 10 minutes**, weigh the pan, repeat in 10-minute steps until two successive pan weights differ by **less than 3.0%** (never beyond 40 minutes). Weigh every sieve with its contents. Keep each fraction in its own labelled bag.
5. **Mass balance:** the sum of all sieve contents and the pan must be within **1%** of the dry laboratory sample mass, otherwise repeat or flag.

## 3. What is recorded, and kept

Original gross mass; every split mass; laboratory-sample wet and dry mass and oven data; each sieve's tare and gross mass; pan masses at each cycle; total shaking time; all size fractions in bags; the field moisture tin results; photographs. The templates `silt_lab_record_template.csv` and `moisture_sequence_record_template.csv` list the fields.

## 4. Three silt bases (computed by `silt_bases.py`)

| Base | Definition | Use |
|---|---|---|
| **S_AP42 (primary)** | mass finer than 75 µm / **all material in the sieved laboratory sample** | the **only** value that goes into AP-42 Eq 1a; AP-42 Figure C.2-4: percent silt = net weight below 200 mesh over total net weight |
| S_4mm | mass finer than 75 µm / mass finer than 4.00 mm | the basis closest to Mandal et al. (2012) as we read it (below 75 µm as a share of material after removing larger particles; sieve stack 4 mm, 2 mm, 425 µm, 75 µm) |
| S_2mm | mass finer than 75 µm / mass finer than 2.00 mm | a stricter fines basis; reported for completeness |

The ratio S_4mm / S_AP42 and S_2mm / S_AP42 are reported for every sample. **If a stable ratio is found on Nichitpur material, it can translate Mandal-type values for this material only, with its spread; it does not make historical values equal to AP-42 silt anywhere else.** Because removing coarse material can only raise the percentage, S_AP42 ≤ S_4mm ≤ S_2mm always.

## 5. Quality assurance

- **Duplicates:** 1 in 10 composites is split into two laboratory samples analysed independently; report the relative difference of S_AP42 (flag above 20%; AP-42 itself notes that silt is highly variable).
- **Mass balance** within 1%; pan convergence rule; balance checked with certified masses before each batch; sieve sets cleaned and checked for damage; sieves run empty occasionally as blanks; oven temperature logged.
- **Chain of custody** and sample IDs; two-person data entry check; raw sheets scanned the same day.
- **Moisture:** drying-curve check on 1 sample in 10; duplicates of the field moisture tins (1 in 5).
- Laboratory partner (CMPDI RI-II or IIT(ISM)) to be named by the owner; the lab's own method accreditation recorded.
- **Open item:** confirm with the EPA contact or the full printed Appendix C.2 whether any oversize removal is expected in the riffle route (the text read here mentions oversize removal only for coning and quartering).

## 6. Moisture before and after watering (the second primary measurement)

At **2 stations** on the route, for each observed water pass: a moisture tin from the wheel track **just before the pass**, then **about 5, 15, 30, 60 and 120 minutes after**; record tanker, volume, route, speed, trucks since the pass, and the same hours' temperature, humidity, solar radiation, wind and rain. **At least 6 spray cycles**, three on hot dry days and three cooler or humid, plus **one day without watering** (the unwatered reference needed for the moisture ratio AP-42 uses). Gravimetric moisture by section 2, step 3.

## 7. What additional sampling reproduces Mandal et al. (2012)

Optional (a "replication module"; not needed for AP-42 compatibility). Mandal sampled **haul, transport and communication roads**, **3 samples each per site**, each from a **1 m × 1 m length of road**, bagged **"after removing larger particles"**, sieved at **4 mm, 2 mm, 425 µm and 75 µm**, moisture by oven drying at **105 °C** to constant mass, dust quantity as kg per metre of road, and a photosizer for the ≤100 µm sizes, January to June 2009. Our protocol already gives the four-sieve classes and S_4mm from the same analysis. To reproduce the rest we would add:
1. **Road classes:** 3 haul-road, 3 transport-road and 3 communication-road samples per round (9 composites) at the same time as the main round, using the 1 m × 1 m collection area (the road width recorded so kg per metre of road can be computed).
2. **Collection without discarding larger particles**, then removal of particles above the cut size *after* the whole sample is weighed, so both bases are available (the cut size is unknown and is one of our questions to the authors).
3. **Moisture at 105 °C to constant mass on stored (bagged) samples**, with the days between collection and analysis recorded, **in addition to** the 110 °C primary value.
4. **Photosizer sizing** (optional; outsourcing to a laboratory with the instrument; not essential, and the published photosizer data are internally inconsistent with Mandal's sieve data).
5. **Seasonal repeat:** 2 to 3 further rounds across the campaign (Mandal's six months).
Cost of the replication module: see NICHITPUR_FIELD_PLAN.md (optional O2).

## 8. Decision rules for using the results
- Silt in or outside 2.8 to 18% (the AP-42 range used so far): report; update the emission-factor input only with S_AP42 measured here.
- A stable S_4mm/S_AP42 ratio with small spread (judged on the data): state the conversion for Nichitpur material only; do not apply it to other mines.
- If duplicates disagree by more than 20% routinely, increase increments per composite before drawing conclusions.
