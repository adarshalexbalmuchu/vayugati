# Indian coal-mine road-dust evidence: technical note (14 Nov 2026)

Written for the project owner and technical reviewers. Question: do Indian studies of coal-mine road dust let us narrow the emission-factor and silt assumptions of the hypothetical Phase 0 road? **Answer: not yet.** The two priority papers could not be read in full; what could be read is either single-sample, differently defined, or not for coal haul roads in Cluster V. No model rerun was done (reason in section 5). Nothing here is a Nichitpur concentration or health claim.

## 1. What was found, and what could be read

| Source | Access | What I actually read |
|---|---|---|
| **Mandal, Kumar, Singh, Chaulya, Bandopadhyay, Mishra (2012)**, "Characterization of different road dusts in opencast coal mining areas of India", *Environ Monit Assess* 184:3427-3441, doi 10.1007/s10661-011-2197-1 | **Full text not accessible**: CIMFR repository PDF is restricted to registered users ("request a copy" on the record, docid 556); Springer paywall; ResearchGate and Academia returned 403 | Repository record and abstract only: road dust from four Indian coalfields; moisture 0.5 to 3.0%, ash 45 to 76%, pH 5.1 to 7.7, water-holding capacity 21 to 32%, bulk density 1.15 to 1.70; the study's purpose is collecting road dust for fuel, not emission factors. **Silt, sampling method, site names, road types and vehicle activity are not in the abstract and were not obtained** |
| **Chaulya et al. (2002)**, "Development of empirical formulae to determine emission rate from various opencast coal mining operations" | **Full text not accessible** (CIMFR restricted, docid 256). **Journal correction: it is *Water, Air and Soil Pollution* 140:21-55**, not *Environ Monit Assess*; a companion, Chakraborty et al. 2002, is *Environ Modelling & Software* 17:467-480 | Abstract only: data from seven coal mines; twelve empirical SPM formulas (drilling, loading and unloading, coal handling plant, dumps, stockyard, workshop, roads); SO2 and NOx negligible; formulas tested at another mine (correlation 85.6 to 99.9%; companion: accuracy 77 to 80%); software "EmissCalc". **The haul-road equation itself was not read.** A search snippet suggests per-metre output (g/s/m) with moisture, silt, wind speed, vehicle speed and frequency as inputs, but its constants are garbled and unverified: not used |
| Kashi et al. (2020), *Nature Environment and Pollution Technology* 19:413-419 (open access) | Read in full | One haul-road dust sample from a **BCCL Block-II (Jharia, Dhanbad district) haul road** (lat 23°46'30" to 23°47'30" N, long 86°10'30" to 86°13'30" E): **20.4% below 75 µm** after screening to below 2.04 mm; and a laboratory test of water retention (below) |
| AP-42 Section 11.9 (western surface coal mining, 7/98) | Read | Measured haul-truck data (US western mines): silt **mean 4.3%, range 1.2 to 19.2% (n = 61)**; moisture **mean 2.4%, 0.3 to 20.1% (n = 60)**; vehicle weight mean 110 Mg (21 to 260). It points to Section 13.2.2 for the equation |
| TERI emission-inventory chapter (using Ghose 2004) | Read | haul-road factor "2.25" with unclear units, haul-road length default 0.7 km (coal), dumper capacity 58 t (coal/ore); PM10 taken as 0.5 of total PM. Not usable as a per-km factor |
| CMPDI 2017 study, Annexure 7 (read earlier) | Read | silt defined as "particles less than 200 mesh" (75 µm, same as AP-42); **silt and moisture were not measured**; the emission rate 0.53 kg PM10 per VKT is "taken from the S&T work (funded by MoC) carried out by CMPDI during 2002-2007", **whose original was not found** |
| Snippets of a companion paper ("Assessment of coal mine road dust properties", four mines: Jamunia, Tara, Jhingurdah, Lakhanpur) | **Unverified search extracts** | silt-and-clay 39 to 45% on haul roads, 41 to 42% on transport roads, one Jamunia haul-road sample about 26%, minimum 10.55%. Jamunia is a BCCL (Jharia) mine; **but the extracts are garbled, the table was not seen, and the size cut and method are unknown**. Recorded as a lead, not as data |

**Practical route to the two papers:** the CIMFR repository's "request a copy" (docid 556 and 256), institutional access, or the authors; that is an owner action. Until then, the extraction the request asked for (road-silt values, sampling methods, site locations, road types, vehicle activity, equations) is **not possible from the originals**.

## 2. Which measurements are comparable with AP-42

AP-42 13.2.2 defines silt as the mass fraction of the loose road-surface material finer than 75 µm (200 mesh), from dry sieving of a surface sample (Appendices C.1 and C.2), with surface moisture as a separate input in the public-road equation only. Equation 1a (industrial roads, the one we use) takes silt and mean vehicle weight; **it has no moisture term**.

| Evidence | Silt definition and method | Comparable with AP-42 silt? |
|---|---|---|
| Kashi 2020, Jharia Block II, 20.4% | below 75 µm as a share of a sample already screened to below 2.04 mm, oven-dried, one lab sample | **No, not directly**: same 75 µm cut, but the pre-screening removes the coarse fraction, so it overstates the share of the whole surface material; n = 1; collected from a road of unknown traffic, dried before testing |
| "Silt and clay" 39 to 45% (snippet) | unknown cut (silt plus clay may be below 63 or 75 µm), unknown method | **Unknown**; not usable until the paper is read |
| AP-42 11.9 haul trucks, 4.3% | AP-42 method, western US coal mines, trucks of mean 110 Mg | Same definition; **different mines, fleet and climate** |
| AP-42 13.2.2 Table 13.2.2-1, 8.4% (2.8 to 18%, 21 samples, 3 sites) | AP-42 method | Same definition; US sites |
| Mandal 2012 moisture 0.5 to 3.0% | moisture of road dust samples; method unknown | **Not the quantity we need**: we need the *ratio* of watered to unwatered surface moisture (Figure 13.2.2-2); a dust-sample moisture says nothing about that ratio |
| Chaulya 2002 formulas | per-metre SPM emission rate; inputs include wind speed and vehicle frequency | **Not interchangeable with AP-42**: different output quantity (SPM, g/s/m), inputs and basis; **do not insert Indian silt or moisture values into AP-42, or AP-42 values into Chaulya's formula** |

## 3. How this compares with our assumptions

- **Silt.** Our central 8.4% comes from AP-42's Table 13.2.2-1 (n = 21 samples at 3 sites); AP-42's own, larger coal-mine haul-truck set gives 4.3% (n = 61). AP-42 Eq 1a at the Phase 0 truck (26 t mean weight) gives **464 g/VKT at 4.3%**, 847 at 8.4%; CMPDI's 530 g/VKT corresponds to **5.0% silt**. So CMPDI's undocumented Indian factor lies between the two US datasets and is close to the lower one. That is suggestive, **not a validation** (CMPDI's basis is unknown, and the two Indian-looking values may agree by accident). The Jharia sample (20.4%) and the unverified 39 to 45% are not comparable, but if they were, they would raise the emission by ×2.2 to ×4.
- **Moisture and drying.** Kashi's laboratory test (10 mL water on 20 g of dried dust, 1 cm layer, 35 °C) retained 88 to 90% of the water at 1 h and **1.65% (40% relative humidity) and 20.4% (70%) at 8 h**, an exponential decay of about 0.57 and 0.21 per hour. Our assumed drying rate is about 0.15 per hour at night and 0.5 to 0.7 per hour in strong sun, plus traffic. The orders of magnitude agree, but the test is one sample with **no traffic, no wind and no radiation**, and its quantity (water retained) is not our moisture ratio. **It does not narrow the post-pass moisture or the drying parameters.**
- **Vehicle activity.** No accessible Indian source gives haul-road traffic for a Jharia mine beyond CMPDI Annexure 7 (20 te dumpers; Nichitpur 2015-16: 94 loaded trips per day).

**Can any input range be narrowed responsibly?** No. The range 2.8 to 18% is not contradicted or supported by any comparable Indian measurement we could read. A defensible statement is only that the central silt could be anywhere from about 4 to 8%, which makes the central emission factor 460 to 850 g/VKT, bracketing CMPDI's 530.

| Silt, % | Source | AP-42 Eq 1a PM10, g/VKT | Relative to our reference | R2 baseline if only silt changes (reference 39.2 µg/m³) |
|---|---|---|---|---|
| 2.8 | AP-42 13.2.2 low | 315 | 0.37 | 14.6 |
| 4.3 | AP-42 11.9 mean | 464 | 0.55 | 21.4 |
| 5.0 | reproduces CMPDI 530 | 530 | 0.63 | 24.5 |
| 8.4 | AP-42 13.2.2 mean (reference) | 847 | 1.00 | 39.2 |
| 18 | AP-42 13.2.2 high | 1,682 | 1.99 | 77.8 |
| 20.4 | Jharia single sample, **not comparable** | 1,882 | 2.22 | 87.1 |

(Columns 4 and 5 are arithmetic: the result scales as silt to the power 0.9 at fixed meteorology and traffic. They are not a new simulation. Hypothetical road.)

## 4. Separating what the model structure gives from what measurements support

The robustness findings of the previous audit must not be read as evidence about watering:
- **By construction (mathematical structure, no measurement involved):** concentrations are lower under every watering scenario because the model defines watering as reducing emission (control efficiency is never negative); the fractional reduction is almost independent of meteorology because modelled concentration is linear in the hourly emission (it changes only through the match between the spray schedule and hourly dispersion); the downwind-greater-than-upwind pattern and decline with distance follow from the ERA5 wind direction and AERMOD's geometry. **None of these is a test of whether watering works at a road or of how much.**
- **Supported by measurement:** nothing in the Phase 0 results. The only measurement-based inputs are AP-42's US silt data, the CMPDI 2013 to 2016 despatch figures, and (as a diagnostic) comparisons of ERA5 with two surface stations. The effectiveness of watering (post-pass moisture, drying) has **no field data** in the accessible record; the one laboratory test above is a single sample.

## 5. Decision on a model rerun

The Indian evidence does not provide compatible, comparable inputs (sections 2 and 3). A rerun would only repeat a one-factor scaling already shown in the table, and a new scenario sweep would again be arbitrary. **No rerun and no new sweep.** The remaining gap is documented instead.

## 6. Dominant uncertainties and whether the data justify moving closer to a real Nichitpur experiment

Dominant, unchanged: road silt (and which AP-42 basis applies), traffic on the road, wind speed at the road, and road-moisture behaviour after watering (which alone decides the fractional benefit). None is reduced by the accessible Indian literature.

The data do **not** justify Nichitpur concentration estimates. They **do** justify preparing a real-site measurement design, because they show the key inputs cannot be taken from literature: (1) silt sampling by the AP-42 method on the Nichitpur-Bansjora route; (2) moisture before and after water passes; (3) weighbridge traffic records; (4) a mast at the road. Public-record follow-ups, in order: obtain the two papers (request a copy, docid 556 and 256) and re-extract section 1's items; look for the CMPDI 2002 to 2007 S&T emission-factor report behind 0.53 kg/VKT; ask CMPDI whether any Cluster V silt or moisture measurements exist; look for Ghose and Majee's Jharia dust papers. The follow-up request for the 2016 hourly meteorology is drafted and **not sent** (DATA_REQUEST_DRAFTS.md, Draft A-2).
