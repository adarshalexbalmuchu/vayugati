export const CAPABILITIES = [
  {
    title: 'One map of the state',
    body: 'Air, water, land, forest, mining and people on one map of Jharkhand, open to anyone.',
  },
  {
    title: 'A page for every district',
    body: 'Published figures shown as charts, with each source named and the table free to download.',
  },
  {
    title: 'Ask the map',
    body: 'Ask a question in plain words and the map shows what you asked about. The panel can be read in English or Hindi.',
  },
  {
    title: 'Compare districts',
    body: 'Set the 24 districts side by side on a published figure.',
  },
  {
    title: 'Change you can see',
    body: 'Satellite pictures from 2000 to 2025, five years apart, set side by side over the same ground.',
  },
  {
    title: 'Follow the water',
    body: 'Ask where a place’s water goes and the map traces its path and the land that drains to it: an estimate from the shape of the land.',
  },
  {
    title: 'Your own area',
    body: 'Draw a circle, a box or a free shape and open it in 3D with what is mapped inside it.',
  },
  {
    title: 'The land in 3D',
    body: 'A district, or an area you draw, with its hills and water standing up.',
  },
]

export const LEVERS = [
  { title: 'Calibrated measurement', body: 'Our monitor is designed to measure six pollutants at neighbourhood scale and to be checked against reference stations.' },
  { title: 'Quality assurance', body: 'We plan to check every sensor for faults, ours and the government’s.' },
  { title: 'Local evidence', body: 'The aim is to show where and when the air is worst, with honest uncertainty.' },
  { title: 'A route to action', body: 'We want decisions agreed with officials in advance, and the air measured before and after.' },
]

// every outside figure on the site comes from one of these; `short` is what the line under a section shows
export const SOURCE = {
  cse: {
    short: 'CSE, 2023',
    label: 'CSE, Status of air quality monitoring in India (2023; network as of December 2022)',
    href: 'https://www.cseindia.org/Note-AQM-Network-analysis.pdf',
  },
  epic: {
    short: 'EPIC, 2025',
    label: 'EPIC, Air Quality Life Index: India Fact Sheet 2025 (2023 data)',
    href: 'https://aqli.epic.uchicago.edu/files/India%20FactSheet_2025_GlobalWV.pdf',
  },
  crea: {
    short: 'CREA, 2026',
    label: 'CREA, Tracing the Hazy Air 2026: Progress Report on NCAP (January 2026; satellite estimates for 2019 to 2024, leaving out 2020)',
    href: 'https://energyandcleanair.org/wp/wp-content/uploads/2026/01/CREA_Tracing-the-Hazy-Air-2026_-Progress-Report-on-National-Clean-Air-Programme-NCAP.pdf',
  },
  niti: {
    short: 'NITI Aayog, 2023',
    label: 'NITI Aayog, National Multidimensional Poverty Index: A Progress Review 2023',
    href: 'https://www.niti.gov.in/sites/default/files/2023-08/India-National-Multidimentional-Poverty-Index-2023.pdf',
  },
  namp: {
    short: 'CPCB station list, 2024',
    label: 'CPCB, Ambient Air Quality Monitoring Network (Manual) under NAMP, as on 19 November 2024',
    href: 'https://cpcb.gov.in/backend/storage/medias/0zzTuw7Y100qqHJumsDa.pdf',
  },
  bulletin: {
    short: 'CPCB daily bulletins',
    label: 'CPCB, National Air Quality Index daily bulletins, 1 September to 8 December 2026',
    href: 'https://cpcb.gov.in/backend/upload/Downloads/AQI_Bulletin_20261027.pdf',
  },
  own: {
    short: 'our checks of CPCB data via OpenAQ',
    label: 'Vayu Gati’s own checks of CPCB real-time data shared through OpenAQ (rules shown on each station’s card on the map)',
    href: 'https://openaq.org',
  },
  quality: {
    short: 'peer-reviewed study, 2024',
    label: 'Urgent issues regarding real-time air quality monitoring data in India: unveiling solutions and implications for policy and health (2024)',
    href: 'https://www.sciencedirect.com/science/article/pii/S2590162124000753',
  },
  tender: {
    short: 'JSPCB tender, 2026',
    label: 'JSPCB, Tender document for 15 continuous air-quality monitoring stations (JSPCB/CAAQMS/2024-25, listed February 2026)',
    href: 'https://jspcb.org.in/wp-content/uploads/2026/02/JSPCB_Final_Tender_for_CAAQMS_with_BC_R6.pdf',
  },
  mongabay: {
    short: 'Mongabay India, 2019',
    label: 'Mongabay India, The burning coalfields of Jharia belch poison for local residents (2019)',
    href: 'https://india.mongabay.com/2019/10/the-burning-coalfields-of-jharia-belch-poison-for-local-residents/',
  },
  fires: {
    short: 'Ministry of Coal, 2025',
    label: 'Ministry of Coal, Rajya Sabha Unstarred Question 60, answered 21 July 2025',
    href: 'https://sansad.in/getFile/annex/268/AU60_R2R7Gn.pdf?source=pqars',
  },
  loksabha: {
    short: 'Lok Sabha, 2026',
    label: 'Ministry of Environment, Lok Sabha Starred Question 309, answered 10 August 2026 (Annexure I)',
    href: 'https://sansad.in/getFile/lsapps/loksabhaquestions/annex/188/AS309_HLoI8a.pdf',
  },
  ngt: {
    short: 'tribunal filing, 2023',
    label: 'Government of Jharkhand, report to the National Green Tribunal in O.A. 687 of 2023',
    href: 'https://www.greentribunal.gov.in/sites/default/files/news_updates/REPORT%20BY%20GOVT.%20OF%20JHARKHAND%20IN%20OA%20NO.687%20of%202023%20AIR%20QUALITY%20INDEX%20IN%20VARIOUS%20CITIES.pdf',
  },
  london: { short: 'Breathe London', label: 'Breathe London, About the network', href: 'https://breathelondon.org/about' },
  rivm: {
    short: 'RIVM, 2025',
    label: 'RIVM, Eight years of Samen Meten: 4,000 sensors (February 2025)',
    href: 'https://www.rivm.nl/nieuws/opbrengst-van-acht-jaar-samen-meten-4000-sensoren-en-7-miljard-metingen',
  },
  beijing: {
    short: 'China’s environment ministry, 2017',
    label: 'Ministry of Ecology and Environment, China, on Beijing’s micro-monitoring stations (2017)',
    href: 'https://www.mee.gov.cn/gkml/hbb/jytafw/201709/t20170928_422694.htm',
  },
}

export type SourceId = keyof typeof SOURCE

export const SOURCES = Object.values(SOURCE)

export const SITUATIONS = [
  {
    range: 'Within 2 km of a monitor',
    share: 'about 4% of Indians',
    body: 'One station describes one point, and faults in its data can go unnoticed. What is needed is routine quality control and a way to extend each reading across a neighbourhood or town.',
  },
  {
    range: '2 to 50 km from a monitor',
    share: 'about 49% of Indians',
    body: 'A distant station is the only reference, and it cannot see a colliery, a brick kiln or a smouldering waste dump. What is needed is local measurement, calibrated against that station.',
  },
  {
    range: 'More than 50 km from a monitor',
    share: 'about 47% of Indians, some 655 million people',
    body: 'There is no nearby ground measurement. Satellite and model estimates give a first picture but are not enough on their own.',
  },
]

export const PHASES = [
  {
    label: 'First',
    title: 'A proposed pilot in Dhanbad–Jharia',
    body: 'We are designing a solar-powered monitor to measure six pollutants: PM2.5, PM10, NO₂, O₃, SO₂ and CO. After testing it beside government reference stations, we plan to place twelve across the coalfield: near mines, haul roads, schools and the town centre. Every reading will be public.',
  },
  {
    label: 'Next',
    title: 'More towns, if it works',
    body: 'If the monitors prove reliable and useful, we will add more across the coalfield and bring the approach to other towns where the air is getting worse. The monitor’s design and the way we calibrate it will be published openly.',
  },
]

export const DELIVERABLES = [
  'A public map of the air across Dhanbad–Jharia, with every value labelled as measured, estimated, flagged or unavailable',
  'Warnings for schools and health centres on the worst days',
  'An honest report on how well the monitors work, including where they fall short',
  'An open monitor design that others can build on',
]

export const FOUNDER = {
  name: 'Adarsh Alex Balmuchu',
  role: 'Founder',
  bio: [
    'Picture living in Jharia, where fires burn in the coal beneath the ground and the smoke reaches your home every day. The nearest reference station can report faulty readings without anyone noticing, so when you ask how bad the air is, nobody can give you a number. A town cannot protect people from air it cannot see.',
    'His interest began at IIM Ranchi, where, while doing his bachelor’s, he and his friends set out to make a documentary on the lives of people in Jharia and Dhanbad. All his research in those years kept returning to the same subject: the lives of people in Jharkhand, their land and their rights, seen through sociology, psychology and the Constitution.',
    'Vayu Gati is his chance to turn that work into something that changes outcomes: a public map of Jharkhand’s air, water and land, alongside solar-powered monitors for places with little reliable data, starting with a proposed pilot in Dhanbad and Jharia, Jharkhand. It brings together software development, spatial data and the validation of air quality calculations.',
  ],
  principles: [
    'Accurate public information',
    'Limitations stated plainly',
    'A working prototype before expanding',
  ],
}
