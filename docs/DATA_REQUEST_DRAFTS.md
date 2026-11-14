# Data requests: short drafts and recipient record (updated 14 Nov 2026)

**This repository has sent nothing.** The owner reports that Draft A (BCCL, CC CMPDI RI-II) has been sent; Drafts B and C and the follow-up A-2 below are unsent. Sender name, role and contact are filled in separately. These shorter drafts replace the three longer ones (longer versions in git history, commit 8cc1899).

## 1. Recipients and verification (checked 14 Nov 2026)

"Verified" below means the address is printed in an official source we could open on that date. **It does not mean delivery is confirmed**; no address was tested by sending.

| To | Address | Official source and what it shows | Status |
|---|---|---|---|
| BCCL Environment Department, Koyla Bhawan, Koyla Nagar, Dhanbad 826005 | gmenv.bccl@coalindia.in | [BCCL "Executives Details of Environment Deptt."](https://archive.bcclweb.in/environment/exe_env_details.pdf) (one page, undated; the URL you gave, bcclweb.in/environment/exe_env_details.pdf, returns the site shell, the PDF is served from archive.bcclweb.in): lists it as the e-mail of the Dy. GM (Env). Also printed on CMPDI test reports in the Cluster V compliance report | **Listed in an official document.** First email already sent by the owner (send date to be recorded here) |
| CMPDI Regional Institute II, Koyla Bhawan, Dhanbad 826005 (CC) | rdri2.cmpdi@coalindia.in | [CMPDI "Regional Institutes" page](https://www.cmpdi.co.in/en/node/5644) (the URL you gave, /en/organisation-profile/regional-institutes, returns 404 today; the page is at /en/node/5644): "Regional Institute - II ... Dhanbad ... email: rdri2[dot]cmpdi[at]coalindia[dot]in", tel +91 326 2230789 | **Listed in an official page** |
| CSIR-NEERI, Director, Nagpur | director.neeri@csir.res.in | [NEERI-hosted PDF UCCW_STP_2026.pdf](https://www.neeri.res.in/file_homes/UCCW_STP_2026.pdf) (2 pages, a technology brochure; the site certificate fails in some tools but opens with curl): "Director, CSIR - NEERI, Nagpur, Maharashtra, director.neeri@csir.res.in". The document does not name the Director | **Listed in an official NEERI document** (not a contact page; not a directory) |
| JSPCB, Dhanbad Regional Office (To); JSPCB Ranchi (CC) | **To: ro_dhanbad@jharkhandspcb.in; CC: ranchijspcb@gmail.com** (owner decision, 14 Nov 2026) | Both are listed on the board's own site, [jharkhandspcb.in/contact.php](https://jharkhandspcb.in/contact.php), checked 14 Nov 2026 (the page also lists ro_ranchi@jharkhandspcb.in and head office H.E.C., Dhurwa, Ranchi 834004). The NIC consent-management page gives the Dhanbad Regional Office as H.I.G.-1, Sardar Patel Nagar, Hirapur, Dhanbad 826001, tel 0326-2204933. **`info@jspcb.org` is no longer suitable and must not be used again**: the page it was printed on is out of date, and the website jspcb.org is now an unrelated German-language site (so it is not the board's domain). **An earlier email was sent to info@jspcb.org** (by the owner, before this check; date and content to be recorded by the owner); it should be treated as possibly undelivered or received by a third party, and nothing further should be sent there | **Listed on the official site; delivery not confirmed** |

Named individuals' addresses appear on the BCCL page; none is used or copied here.

## 2. Draft A: BCCL Environment Department (CC: CMPDI RI-II)

**Subject:** Request: Nichitpur colliery haul-road and dust-monitoring information

Dear Sir/Madam,

We are building a public, documented air-quality model for the Jharia coalfield. Using BCCL's Cluster V compliance reports (to March 2026) and the CMPDI 2017 road study, may we request, in any form (monthly totals are enough):

1. Nichitpur coal despatch by road and by rail, monthly, 2023-24 to 2025-26, with weighbridge totals (colliery and Bansjora siding).
2. The truck route from Nichitpur to the siding: length, surface, width, and a map or GPS trace.
3. Fleet size and payloads, operating hours and rest days.
4. Water-spray schedule and records for this route (passes per day, times, volumes), and which sprinkler inventory is current.
5. CMPDI fortnightly PM10/PM2.5 results for Nichitpur (A8) and nearby stations since October 2023, with sampling dates and coordinates; the status and data of the real-time PM10 analysers at Bansjora siding; the 2016 on-site hourly meteorological data (Dugda Guest House) behind Annexure 7.
6. Any update to the 2017 road-dust study.

We will cite BCCL/CMPDI, state limits, and share outputs for correction before publishing. We are not asking to deploy anything.

Thank you, [sender]

### Draft A-2: follow-up to the BCCL/CMPDI thread (NOT SENT; send as a reply in the existing thread, after owner approval)

**Subject:** (reply in the same thread) Follow-up: hourly meteorological records, Dugda Guest House, 1 Jan to 31 Mar 2016

Dear Sir/Madam,

Further to our earlier request, item 5: CMPDI's 2017 road-transport dust study for Cluster V (job 094214112, Annexure 7 of the compliance reports) used a meteorological station on the roof of the BCCL Dugda Guest House, with hourly records from 1 January to 31 March 2016. The report gives only summary statistics. Could you share the **original hourly records** (spreadsheet or CSV is fine), with:

1. Timestamp for each record: date and hour, whether the stamp is the start or the end of the hour, and the time zone (IST or UTC).
2. Wind speed (m/s) and wind direction (degrees, and whether it is the direction the wind blows from), with averaging period and recording resolution.
3. Temperature (°C), relative humidity (%), rainfall (mm per hour), and, if recorded, cloud cover and station pressure.
4. Instrument details: make and model of the sensors, starting threshold of the anemometer, height of each sensor above the roof and above ground, and the roof height.
5. Station coordinates (decimal degrees, with datum) and a short description of the surroundings.
6. Quality-control information: missing or rejected values and how they are flagged, calibration dates, and how calm hours were defined (the study text gives 45% calm, its Table 1.2 gives 48.4%).

If hourly data no longer exist, the WRPLOT input file or daily summaries would still help. We will cite CMPDI/BCCL and share anything we produce for correction.

Thank you, [sender]

## 3. Draft B: CSIR-NEERI, Director

**Subject:** Request: inputs and clarification, Jharia source apportionment report (April 2022)

Dear Director,

We are using the final report (annexed in NGT OA 687 of 2023) for a public, reproducible model. Could you share, or point us to:

1. Which source shares are final: section 4.2 text (summing to 113%, 107%, 107%, 105%) or Figures 4.2/4.3 and section 4.3 (summing to 100%)?
2. The CMB inputs, outputs and profile list; which profile represents "coal mining", and whether mine and haul-road dust may sit under road or soil dust.
3. The Table 2.7 workbook (EEA 2019 factors, activity data, year) and the AERMOD source and meteorological inputs.
4. Per-sample PM10/PM2.5 data with site coordinates, and the status of Katras II.

We will cite NEERI and share our analysis before publication.

Thank you, [sender]

## 4. Draft C: JSPCB (corrected; ready to send on the owner's approval)

**To:** ro_dhanbad@jharkhandspcb.in   **CC:** ranchijspcb@gmail.com   (do not use info@jspcb.org)

This is a corrected request: if the earlier message to info@jspcb.org reached anyone at JSPCB it did not do so through the board's domain, so the text below stands alone and refers to no earlier email.

**Subject:** Request: ambient air-quality station details and data, Dhanbad district

Dear Sir/Madam,

For a public, documented model of Dhanbad and Jharia air quality, could you provide: (1) the list of ambient monitors in Dhanbad district with coordinates, instrument type and status; (2) hourly or daily PM10 and PM2.5 from 2022, with validation flags; (3) reasons and dates for data gaps (for example the Sardar Patel Nagar PM10 series, ending August 2026 in the open feed); (4) calibration or co-location records. We will cite JSPCB and share outputs for correction.

Thank you, [sender]

## 5. Follow-up schedule and literature requests

**Draft A-2 (hourly 2016 Dugda meteorology): approved by the owner on 14 Nov 2026; stays unsent.** It is a reply in the existing BCCL/CMPDI thread (To gmenv.bccl@coalindia.in, CC rdri2.cmpdi@coalindia.in), never a new thread or a duplicate. **Send about five working days after the first email if no substantive reply has arrived.**

| Item | Value |
|---|---|
| Date the first BCCL/CMPDI email was sent | _owner to record_ |
| Substantive reply received (date, from whom) | _owner to record_ |
| Follow-up due (first email + 5 working days, excluding weekends and public holidays) | _to be calculated once the send date is recorded_ |
| Follow-up sent (date) | _owner to record_ |

**Full-text requests for the literature (owner approved; they need the owner's email address and a CAPTCHA, so they are submitted by the owner):**

| Paper | "Request a copy" link | Record |
|---|---|---|
| Mandal et al. (2012), *Environ Monit Assess* 184:3427-3441 | http://cimfr.csircentral.net/cgi/request_doc?docid=556 | https://cimfr.csircentral.net/586/ |
| Chaulya et al. (2002), *Water, Air and Soil Pollution* 140:21-55 | http://cimfr.csircentral.net/cgi/request_doc?docid=256 | https://cimfr.csircentral.net/133/ |

Links found on the two repository records on 14 Nov 2026. Suggested message for the form: "Request for a research copy of this paper for a public, non-commercial study of coal-mine road dust in the Jharia coalfield; we will cite it." **Status, 14 Nov 2026 (from the owner's screenshot):** the owner tried the form for Mandal et al. (docid 556) and the repository returned **"The system is currently unable to send email"** and a configuration warning (**"Unknown field reference captcha"**). The request is therefore **not confirmed as submitted**. The Chaulya form (docid 256) has not been tried. The fault is on the repository's side. Options, in order: (1) retry the form later; (2) use the "administrator" link on the form page to report the fault and ask for the copies; (3) write to the paper's authors or the CIMFR library through addresses on the CIMFR site (none has been looked up yet); (4) institutional access (a university or CSIR library) or the publisher. The owner's email address is not recorded in this repository. Status values to record: _submitted (date) / received (date)_.

**Update (14 Nov 2026): the owner has obtained the full texts of both papers from another route, and both have been read** (INDIAN_ROAD_DUST_EVIDENCE.md v2). The CIMFR requests are no longer needed. The copies are not stored in the repository. Questions that only the authors can answer are listed at the end of the evidence note.
