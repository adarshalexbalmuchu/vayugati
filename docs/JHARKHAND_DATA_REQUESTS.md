# Data requests for the Jharkhand platform

Open data requests that need a person to send them. Fill the `[brackets]`, send, and file the reply under
`data/jharkhand/sources/` with its date.

## 1. Dropped: Global Energy Monitor

Not used. The platform keeps to government sources (decision of 7 Nov 2026); the Global Energy Monitor layers were
removed. Mine owners will come from official lists once the Department (below) or Coal India releases them.

## 2. Jharkhand Department of Mines and Geology, mining lease list (now the main request)

Purpose: lease holder, mineral and area per lease for non-coal mines (iron ore, bauxite, limestone, mica, stone).

> Subject: Request for the list of mining leases of Jharkhand (RTI-free public data)
>
> Could the Department please share the current list of granted mining leases in Jharkhand (lessee, mineral, village,
> district, area in hectares, grant and expiry dates) and, if available, the lease boundary coordinates or shapefiles?
> The data will be shown, with the Department credited, on a non-commercial public map of Jharkhand.

If there is no reply in two weeks, the same list can be requested under the Right to Information Act, 2005 (Form: an
application to the Public Information Officer of the Department, with the fee as per Jharkhand RTI rules).

## 3. GSI Bhukosh: geology, minerals and landslide susceptibility (drafted 10 Nov 2026)

Free, but only after an account and acceptance of the terms; the files then arrive by email. Nothing here can be fetched without that, so a person has to do it.
Steps: register at bhukosh.gsi.gov.in, accept the terms, and ask for (1) the geological map and the mineral map of Jharkhand at the finest scale published (1:50,000 where it exists, else 1:250,000),
(2) the mineral occurrence points for Jharkhand, and (3) the National Landslide Susceptibility Map and landslide inventory for Jharkhand (it was published at 1:50,000 for landslide-prone
hilly areas, and may hold little for the Chota Nagpur plateau: ask, do not assume). File the reply under `data/jharkhand/sources/gsi/` with its date and the terms text.

> Could GSI share, for a non-commercial public map of Jharkhand with GSI credited, the geological and mineral map of Jharkhand (finest scale available), the mineral occurrence
> locations, and the landslide susceptibility map and inventory for the state? Please say in what format and under what terms they may be shown.

## 4. Bhuvan (NRSC): land use land cover 1:50,000 (drafted 10 Nov 2026)

Bhuvan's April 2026 update says LULC 1:50,000 shapefiles for 2005-06, 2011-12 and 2015-16 can be downloaded, with a download link sent by email once the request is approved.
Steps: register on bhuvan.nrsc.gov.in, request the Jharkhand districts for those three years, and keep the approval email and the terms. If it comes, it gives the official
classification at three dates (our land cover picture is ESA WorldCover 2021, a global product).

> Request: LULC 1:50,000 shapefiles (2005-06, 2011-12, 2015-16) for the 24 districts of Jharkhand, for a free non-commercial public map with NRSC credited.

## 5. IMD: terms for the rainfall grid, optional (drafted 10 Nov 2026)

IMD's 0.25 degree daily rainfall grid (1901 to 2024, NetCDF, cite Pai et al. 2014, from imdpune.gov.in) can be downloaded, but its page states no licence or redistribution terms and
gives no direct file links. Rain is already shown from CHIRPS and checked against IMD's published normals (within 3 to 6%), so this is only worth doing for an official-source layer.
Write to the Climate Prediction Group, IMD Pune (the page lists cmagpune@gmail.com):

> May maps derived from the IMD 0.25 degree gridded rainfall data be shown on a free, non-commercial public website, with IMD and Pai et al. (2014) cited? Are IMD district
> rainfall normals for Jharkhand available, and under what terms?

## 6. CPCB water quality (not reachable by script, 10 Nov 2026)

data.gov.in refuses automated access (403) and the India-WRIS interface has no documented API; the datasets found there are annual and old (2012 to 2014), with no Jharkhand-specific
resource confirmed. A person should open the CPCB National Water Quality Monitoring Programme page or India-WRIS in a browser, find the Jharkhand stations and the latest years, and save the
download under `data/jharkhand/sources/waterquality/` with its date. Only a complete, dated station series with a named parameter list (BOD, dissolved oxygen, and so on) should be shown, as measured values.

## 7. Not needed any more

- HydroSHEDS licence enquiry: India-WRIS covers the rivers, basins and dams, and its layers are in the map.
