import { createClient } from '@supabase/supabase-js';
import { cachedWorkspace, cacheWorkspace, clearCachedWorkspaces, createSalesDocument, deleteAccount, inviteMember, loadAuditLog, loadWorkspace, reportClientError, saveWorkspaceRecords, setFeedbackStatus, setSalesDocumentStatus, signedInElsewhere, startSubscription, updateOrganization, uploadProductImage, productImageUrls, loadCatalogPhotos, isPlatformAdmin, uploadCatalogPhoto, removeCatalogPhoto, sendAppFeedback, loadAppFeedback, removeAppFeedback, applyReferral, appLinks, supportLink, isSample, addSampleData, removeSampleData, sampleTrades, setBusinessTypes, ensureWalkInCustomer, walkInCustomerId, deleteDelivery, deleteLabourRecord, billDeliveries, createPurchaseBill, deletePurchaseBill, recordPayment, deletePayment, paymentMethods, createCreditNote, loadReferrals } from './supabase-data.js';
import { catalogPhotoUrl, photoCredits, productArtSvg, productKindLabels, productKinds, applianceGroup, applianceGroups, groupsIn } from './product-icons.js';
const groupLabel = item => applianceGroups.find(([key]) => key === applianceGroup(item))?.[1] || 'Other';
import { stateFromGstin, stateOptions, taxBreakup, validPhone, joinPhone, splitPhone, validUpi } from './gst.js';
import { catalog, catalogItem, isService, productCategories, productUnits } from './catalog.js';
import { parsePriceList, priceListTemplate } from './price-import.js';
import { catalogFor, jobTypesFor, sampleTradeFor, trades } from './trades.js';
import { depositHeld, jarsHeld, monthlyBills, regularCustomers } from './deliveries.js';
import { addMonths, amcActive, amcRenewal, amcRenewals, amountDue, amountPaid, firstServiceDate, monthReport, purchaseTotals, returnable, serviceDue, unpaidInvoices, whatsappLink } from './reminders.js';
import { gstr1 } from './gstr1.js';
import { referralProgress } from './referrals.js';
import { projectList, projectProgress, sectionQuotation, stageBar, stageStatuses, stageTemplate, stagesOf } from './projects.js';
import { addToCart, cartCount, changeDue, cleanCode, counterMethods, hasCounter, productByCode, searchProducts, setCartQty, shortStock, soldCounts } from './counter.js';
import { billingModes, paperAlerts, sortedVehicles, travelBoard, travelTrades, tripClashes, tripDays, tripBill, tripsInMonth, vehicleKinds, vehiclePapers, vehicleStatuses } from './travel.js';
import { clashes, dayBoard, guestRegister, idTypes, nationalities, nightsBetween, registerCsv, roomCalendar, roomStatuses, sortedRooms, stayBill, stayTrades } from './stays.js';
import { addDays, attendanceStatuses, labourTrades, paySheet, paySheetText, weekStart, workerBalance, workerPaymentKinds } from './labour.js';
import { boqSections, documentDetails as sharedDocumentDetails, documentHtml, invoiceRegisterHeader, invoiceRegisterRows } from './documents.js';
import { languages, getLanguage, setLanguage, t, msg } from './i18n.js';
import { version as appVersion } from '../package.json';
import './styles.css';

// Dates on screen follow the chosen language (printed documents stay English).
const dateLocale = `${getLanguage()}-IN`;
document.documentElement.lang = getLanguage();

const icons = {
  person: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><circle cx="12" cy="8" r="3.5"/><path d="M4.5 21a7.5 7.5 0 0 1 15 0"/></svg>',
  service: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M14 6 18 2l4 4-4 4M20 8l-8.5 8.5M13 5l6 6M5 8l4-4 4 4-4 4M3 20l5-5 4 4-5 5H3z"/></svg>',
  invoice: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M5 3h14v18l-3.5-2-3.5 2-3.5-2L5 21zM8 8h8M8 12h8M8 16h4"/></svg>',
  // The TiruFix logo: a water drop with ripples (matches the app icon).
  brand: '<svg viewBox="180 200 664 640" aria-hidden="true"><path d="M232 488 L512 262 L792 488" fill="none" stroke="currentColor" stroke-width="72" stroke-linecap="round" stroke-linejoin="round"/><path d="M316 430 V744 Q316 772 344 772 H680 Q708 772 708 744 V430" fill="none" stroke="currentColor" stroke-width="72" stroke-linecap="round" stroke-linejoin="round"/><path transform="translate(512 600) scale(14.5) translate(-12 -12)" d="M22.7 19l-9.1-9.1c.9-2.3.4-5-1.5-6.9-2-2-5-2.4-7.4-1.3L9 6 6 9 1.6 4.7C.4 7.1.9 10.1 2.9 12.1c1.9 1.9 4.6 2.4 6.9 1.5l9.1 9.1c.4.4 1 .4 1.4 0l2.3-2.3c.5-.4.5-1.1.1-1.4z" fill="currentColor"/></svg>',
  product: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M4 7.5 12 3l8 4.5-8 4.5zM4 12l8 4.5 8-4.5M4 16.5 12 21l8-4.5"/></svg>',
  search: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="10.8" cy="10.8" r="6.8"/><path d="m16 16 4.5 4.5"/></svg>',
  plus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 5v14M5 12h14"/></svg>',
  calendar: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18"/></svg>',
  close: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="m6 6 12 12M18 6 6 18"/></svg>',
  google: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="#4285F4" d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.4h6.5a5.6 5.6 0 0 1-2.4 3.6v3h3.9c2.3-2.1 3.5-5.2 3.5-8.7z"/><path fill="#34A853" d="M12 24c3.2 0 6-1.1 8-2.9l-3.9-3c-1.1.7-2.5 1.2-4.1 1.2-3.1 0-5.8-2.1-6.7-5H1.3v3.1A12 12 0 0 0 12 24z"/><path fill="#FBBC05" d="M5.3 14.3a7.2 7.2 0 0 1 0-4.6V6.6h-4a12 12 0 0 0 0 10.8l4-3.1z"/><path fill="#EA4335" d="M12 4.8c1.8 0 3.3.6 4.6 1.8l3.4-3.4A12 12 0 0 0 1.3 6.6l4 3.1c.9-2.9 3.6-4.9 6.7-4.9z"/></svg>',
  undo: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/></svg>',
  download: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M12 3v12m-5-5 5 5 5-5M4 19v2h16v-2"/></svg>'
};
const roleLabels = { owner: msg('Owner'), technician: msg('Technician'), shop: msg('Shop'), customer: msg('Customer') };
// Values stored in the database and shown through t(value). Listed here so they are translated.
msg('Owner'); msg('Technician'); msg('Shop'); msg('Customer');
msg('Residential'); msg('Commercial'); msg('Apartment');
msg('Scheduled'); msg('In progress'); msg('Completed'); msg('Cancelled');
msg('Draft'); msg('Sent'); msg('Pending'); msg('Paid');
msg('Invoice'); msg('Quotation');
msg('Purifiers'); msg('Accessories'); msg('Spare parts'); msg('Materials'); msg('Services');
msg('Cash'); msg('UPI'); msg('Card'); msg('Bank transfer'); msg('Cheque');
// Appliance types (applianceGroups in product-icons.js), shown with t().
msg('All types'); msg('CCTV & security'); msg('Construction materials'); msg('AC & refrigeration'); msg('Glass, aluminium & fabrication'); msg('Home services'); msg('Packaged drinking water'); msg('General & provisional store'); msg('Groceries & daily needs'); msg('Groceries'); msg('Walk-in customer'); msg('Taken'); msg('Refunded'); msg('Paints & painting'); msg('Appliances & RO'); msg('Paint shop'); msg('Electrical & plumbing'); msg('Interiors & carpentry'); msg('Construction'); msg('Exteriors, glass & roofing'); msg('Interiors & furniture'); msg('Electrical'); msg('Hardware & tools'); msg('Paints & painting'); msg('Plumbing & sanitary'); msg('Solar'); msg('Water purifiers'); msg('Air conditioners'); msg('Refrigerators & freezers'); msg('Washing machines & dishwashers'); msg('TVs & audio'); msg('Kitchen appliances'); msg('Water heaters'); msg('Coolers, fans & room heaters'); msg('Cleaning & personal care'); msg('Inverters, batteries & stabilizers'); msg('Water pumps'); msg('Other');
msg('Active'); msg('Inactive');
// Labour attendance and payments to workers (labour.js), shown with t().
msg('Present'); msg('Half day'); msg('Absent'); msg('Wages'); msg('Advance');
// Project stage statuses (projects.js), shown with t().
msg('Not started'); msg('Running'); msg('Done');
// Rooms, bookings and the guest register (stays.js), shown with t().
msg('Booked'); msg('Checked in'); msg('Checked out'); msg('Cancelled'); msg('Clean'); msg('Dirty'); msg('Maintenance');
msg('Aadhaar'); msg('Driving licence'); msg('Passport'); msg('Voter ID'); msg('PAN'); msg('Other'); msg('Indian'); msg('Foreign');
// Trips, vehicles, drivers and tour packages (travel.js), shown with t().
msg('On trip'); msg('Completed'); msg('Per km'); msg('Per day'); msg('Fixed fare'); msg('Per person'); msg('Available'); msg('Insurance'); msg('Permit'); msg('Fitness'); msg('Pollution (PUC)');
msg('Hatchback'); msg('Sedan'); msg('SUV'); msg('Tempo traveller'); msg('Mini bus'); msg('Bus'); msg('Auto'); msg('Active'); msg('Inactive');
msg('Customer feedback'); msg('Issue'); msg('Bug'); msg('Feature request');
msg('Normal'); msg('High'); msg('Urgent');
msg('New'); msg('In review'); msg('Planned'); msg('Resolved'); msg('Closed');
msg('Site visit / measurement'); msg('Painting work'); msg('Electrical work'); msg('Plumbing work'); msg('Carpentry / interior work'); msg('Civil / construction work'); msg('Fabrication work'); msg('Installation'); msg('Uninstallation'); msg('Repair'); msg('Service / cleaning'); msg('Gas refill'); msg('Filter replacement'); msg('Routine maintenance'); msg('Quarterly maintenance'); msg('Low water flow'); msg('Other');
// Price tiers, shown lower-case inside sentences.
msg('customer'); msg('technician'); msg('shop');
const viewTitles = { overview: msg('Overview'), counter: msg('Counter'), customers: msg('Customers'), jobs: msg('Service jobs'), sales: msg('Sales & invoices'), catalog: msg('Product catalogue'), deliveries: msg('Deliveries'), labour: msg('Labour'), projects: msg('Projects'), stays: msg('Rooms'), travel: msg('Trips'), amc: msg('AMC contracts'), purchases: msg('Purchases'), accounts: msg('Accounts & access'), feedback: msg('Feedback') };
const emptyData = { customers: [], jobs: [], products: [], accounts: [], documents: [], feedback: [], amc: [], suppliers: [], purchases: [] };
const environment = import.meta.env;
const supabaseUrl = environment.VITE_SUPABASE_URL || '';
const supabaseAnonKey = environment.VITE_SUPABASE_ANON_KEY || '';
// The Google Cloud "Web application" OAuth client ID. Without it the Google button is hidden.
const googleWebClientId = environment.VITE_GOOGLE_WEB_CLIENT_ID || '';
const googleSignInFlag = 'clearflow-google-sign-in';
const signedInElsewhereMessage = msg('This account is already signed in on another device. Sign in again and choose OK to sign out the other device, or sign out there first.');
// Read invite/recovery link details before the Supabase client consumes and clears the URL hash.
const authLinkParams = new URLSearchParams(window.location.hash.slice(1));
const authLinkType = authLinkParams.get('type');
const authLinkError = authLinkParams.get('error_description');
// The public delete-account page links here so people can delete their account from the web.
let deleteAccountRequested = new URLSearchParams(window.location.search).get('action') === 'delete-account';
// The app's Renew button links here, to choose a plan in My account.
let renewRequested = new URLSearchParams(window.location.search).get('action') === 'renew';
// A referral link (?ref=CODE) fills in the code when this visitor sets up their business.
const referralParam = new URLSearchParams(window.location.search).get('ref') || '';
if (/^[A-Za-z0-9]{6}$/.test(referralParam)) { try { localStorage.setItem('clearflow-ref', referralParam.toUpperCase()); } catch { /* optional */ } }
function savedReferral() { try { return localStorage.getItem('clearflow-ref') || ''; } catch { return ''; } }
const supabaseClient = supabaseUrl && supabaseAnonKey ? createClient(supabaseUrl, supabaseAnonKey) : null;
window.addEventListener('error', event => reportClientError(supabaseClient, event.error || event.message, appVersion));
window.addEventListener('unhandledrejection', event => reportClientError(supabaseClient, event.reason, appVersion));
// True when the workspace came from the on-device copy because the network was unavailable.
let offlineSince = null;
let auditLog = [];
const appShell = document.getElementById('app-shell');
const authRoot = document.getElementById('auth-root');
let data = emptyData;
let authSession = null;
let profile = null;
let organization = null;
let view = 'overview';
let salesTab = 'All documents';
let amcFilter = 'Running';
let deliveryTab = 'Day';
let deliveryDate = '';
let deliveryMonth = '';
let deliveryProduct = '';
let deliveryExtra = [];
let labourTab = 'Attendance';
let projectId = '';
let stayTab = 'Today';
let stayStart = '';
let stayMonth = '';
let counterCart = [];
let counterSearch = '';
let counterCustomer = '';
let counterMethod = 'Cash';
let counterGiven = '';
let counterGst = null;
let travelTab = 'Today';
let travelMonth = '';
let labourDate = '';
let labourWeek = '';
let catalogTab = 'All products';
let catalogType = 'all';
let searchQuery = '';
let roleView = 'customer';
// Shared catalogue photo links by key (see loadCatalogPhotos), and whether this user manages them.
let catalogPhotoLinks = {};
let platformAdmin = false;
let photoLibraryOpen = false;
// The app feedback inbox (platform admins only), shown over the current page.
let appFeedbackOpen = false;
let appFeedbackRows = null;
let photoLibraryQuery = '';
const page = document.getElementById('page');

function renderBackendConfigMessage() {
  appShell.hidden = true;
  authRoot.hidden = false;
  authRoot.className = 'auth-screen';
  authRoot.innerHTML = `<section class="auth-card">${authBrand()}<div class="eyebrow" style="margin-top:24px">${t('Backend setup required')}</div><h1>${t('Connect your business workspace')}</h1><p>${t('Sign-in and shared records are disabled until this app is connected to your Supabase project.')}</p><div class="notice"><strong>${t('Next:')}</strong> ${t('create the database using {schema}, then configure {url} and {key} for your build.', { schema: '<code>supabase/schema.sql</code>', url: '<code>VITE_SUPABASE_URL</code>', key: '<code>VITE_SUPABASE_ANON_KEY</code>' })}</div><p class="auth-footnote">${t('The public anon key is protected by database row-level security. Never add a service-role key to this app.')}</p></section>`;
}
// The language picker on the sign-in screen and in My account. Changing it reloads the app.
function languagePicker(id) {
  return `<label for="${id}">${t('Language')}</label><select id="${id}" data-language-select>${languages.map(language => `<option value="${language.code}" ${language.code === getLanguage() ? 'selected' : ''}>${esc(language.name)}</option>`).join('')}</select>`;
}
function renderAuth(mode = 'sign-in', message = '') {
  appShell.hidden = true;
  authRoot.hidden = false;
  const creating = mode === 'sign-up';
  authRoot.className = 'auth-screen landing';
  const card = `<section class="auth-card" id="auth-card"><h1 class="auth-title">${creating ? t('Create your workspace') : t('Welcome back')}</h1><p>${creating ? t('Set up the owner account for your business.') : t('Sign in to your business workspace.')}</p>${message ? `<div class="auth-message" role="status">${esc(message)}</div>` : ''}${googleWebClientId ? `<button class="button secondary google-button" type="button" data-google-sign-in>${icons.google} ${t('Continue with Google')}</button><div class="auth-divider"><span>${t('or use email')}</span></div>` : ''}<form class="auth-form" id="auth-form">${creating ? `<div class="field"><label for="auth-full-name">${t('Your name')}</label><input id="auth-full-name" name="full_name" autocomplete="name" required maxlength="160"></div><div class="field"><label for="auth-phone">${t('Phone number')}</label><div class="phone-row"><input name="country_code" aria-label="${t('Country code')}" inputmode="tel" maxlength="5" value="+91"><input id="auth-phone" name="phone" type="tel" autocomplete="tel" required inputmode="tel" maxlength="18" placeholder="98480 12345"></div></div><div class="field"><label for="auth-organization">${t('Business name')}</label><input id="auth-organization" name="organization_name" required maxlength="160"></div><div class="field"><label for="auth-gstin">${t('Business GSTIN (optional)')}</label><input id="auth-gstin" name="gstin" maxlength="15" autocomplete="off"></div>` : ''}<div class="field"><label for="auth-email">${t('Email')}</label><input id="auth-email" name="email" type="email" autocomplete="email" required></div><div class="field"><label for="auth-password">${t('Password')}</label><input id="auth-password" name="password" type="password" autocomplete="${creating ? 'new-password' : 'current-password'}" minlength="8" required></div><button class="button" type="submit">${creating ? t('Create account') : t('Sign in')}</button></form><button class="auth-switch" type="button" data-auth-mode="${creating ? 'sign-in' : 'sign-up'}">${creating ? t('Already have an account? Sign in') : t('New business? Create an account')}</button>${creating ? `<p class="auth-footnote">${t('By creating an account you agree to the {terms} and {privacy}.', { terms: `<a href="./terms.html" target="_blank" rel="noopener">${t('terms of service')}</a>`, privacy: `<a href="./privacy.html" target="_blank" rel="noopener">${t('privacy policy')}</a>` })}</p>` : `<button class="auth-switch" type="button" data-reset-password>${t('Forgot password?')}</button>`}<p class="auth-footnote">${t('Invited technicians, shops, and customers: open the invitation email from your business to set your password, then sign in here.')}</p><div class="field auth-language">${languagePicker('auth-language')}</div></section>`;
  authRoot.innerHTML = landingPage(card);
  authRoot.querySelector('[data-auth-mode]').addEventListener('click', event => renderAuth(event.currentTarget.dataset.authMode));
  authRoot.querySelectorAll('[data-start-trial]').forEach(button => button.addEventListener('click', () => { renderAuth('sign-up'); document.getElementById('auth-card').scrollIntoView({ behavior: 'smooth', block: 'center' }); }));
  authRoot.querySelector('[data-reset-password]')?.addEventListener('click', () => renderPasswordResetRequest());
  authRoot.querySelector('[data-google-sign-in]')?.addEventListener('click', async event => {
    event.currentTarget.disabled = true;
    try {
      await signInWithGoogle();
    } catch (error) {
      renderAuth(mode, errorMessage(error, t('Google sign-in failed. Try again.')));
    }
  });
  authRoot.querySelector('#auth-form').addEventListener('submit', async event => {
    event.preventDefault();
    const values = Object.fromEntries(new FormData(event.currentTarget).entries());
    const submit = event.currentTarget.querySelector('[type="submit"]');
    if (creating) {
      const phoneInput = event.currentTarget.querySelector('#auth-phone');
      values.phone = joinPhone(values.country_code, values.phone);
      if (!validPhone(values.phone)) {
        phoneInput.setCustomValidity(t('Enter a valid mobile number and country code.'));
        phoneInput.reportValidity();
        phoneInput.addEventListener('input', () => phoneInput.setCustomValidity(''), { once: true });
        return;
      }
    }
    submit.disabled = true;
    try {
      if (creating) {
        const { data: result, error } = await supabaseClient.auth.signUp({
          email: values.email.trim(),
          password: values.password,
          options: { ...webRedirectOption('emailRedirectTo'), data: { full_name: values.full_name.trim(), phone: values.phone.trim(), organization_name: values.organization_name.trim(), gstin: values.gstin.trim() } }
        });
        if (error) throw error;
        if (result.session) await openAuthenticatedApp(result.session);
        else renderAuth('sign-in', t('Check your email to confirm the owner account, then sign in to finish workspace setup.'));
      } else {
        const { data: result, error } = await supabaseClient.auth.signInWithPassword({ email: values.email.trim(), password: values.password });
        if (error) throw error;
        await finishSignIn(result.session);
      }
    } catch (error) {
      renderAuth(mode, errorMessage(error, t('Sign-in failed. Check your details and try again.')));
    }
  });
}
// One device per login: undo a new sign-in while the account is signed in somewhere else.
// The person has just proved who they are, so they may move the login here instead.
async function finishSignIn(session) {
  if (await signedInElsewhere(supabaseClient)) {
    const moved = window.confirm(t('This account is signed in on another device. Sign it out there and continue here?'))
      && !(await supabaseClient.auth.signOut({ scope: 'others' })).error;
    if (!moved) {
      await supabaseClient.auth.signOut({ scope: 'local' });
      renderAuth('sign-in', t(signedInElsewhereMessage));
      return;
    }
  }
  await openAuthenticatedApp(session);
}
// Google sign-in: Supabase redirects to Google and back, and initializeApp() finishes the sign-in.
async function signInWithGoogle() {
  sessionStorage.setItem(googleSignInFlag, '1');
  const { error } = await supabaseClient.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: window.location.origin + window.location.pathname } });
  if (error) { sessionStorage.removeItem(googleSignInFlag); throw error; }
}
// Email links return to the page they were requested from.
function webRedirectOption(name) {
  return { [name]: window.location.origin + window.location.pathname };
}
// The public front page: what TiruFix does, screenshots and pricing, with the sign-in or sign-up
// card at the top so returning users sign in straight away.
function landingPage(card) {
  const features = [
    [icons.invoice, t('GST invoices and quotations'), t('Bills with HSN or SAC, GST and a UPI QR code. Take advances and part payments. Share as PDF on WhatsApp.')],
    [icons.service, t('Service jobs'), t('Schedule visits, assign technicians and follow every job until it is done.')],
    [icons.calendar, t('Reminders that bring money in'), t('Service due, pending payments and AMC renewals, each with a ready WhatsApp message.')],
    [icons.product, t('Ready product catalogue'), t('700+ products and services for every trade, with HSN or SAC and GST filled in. Or import your price list from Excel.')],
    [icons.download, t('Stock and purchases'), t('Stock goes down when you sell and up when you enter a supplier bill.')],
    [icons.person, t('Reports for your accountant'), t('Monthly sales, GST and GSTR-1 files in the GST offline tool format.')]
  ];
  const shots = [['1-overview', t('Your whole business, one screen.')], ['2-reminders', t('Never miss a service or payment.')], ['4-invoice', t('GST bills with a UPI QR.')], ['6-report', t('Know your month in numbers.')]];
  return `<header class="landing-top"><div class="auth-brand"><div class="brand-mark">${icons.brand}</div><div><div class="brand-name">tirufix</div><div class="brand-caption">${t('SERVICE · SALES · STOCK')}</div></div></div><nav class="landing-links"><a href="#landing-pricing">${t('Pricing')}</a><a href="${esc(supportLink(t('Hi TiruFix, I would like to know more about the app.')))}" target="_blank" rel="noopener">${t('WhatsApp us')}</a><a href="${appLinks.play}" target="_blank" rel="noopener">${t('Android app')}</a></nav></header>
    <section class="landing-hero"><div class="landing-copy"><div class="eyebrow">${t('For businesses that sell, install and service')}</div><h2>${t('GST bills, service jobs and stock in one app')}</h2><p>${t('TiruFix helps dealers and service businesses bill faster, remind customers on WhatsApp and never lose track of a service visit.')}</p><ul class="landing-points"><li>${t('Appliances, RO, AC, paints, electrical, plumbing, CCTV, solar, interiors, construction, packaged water and general stores.')}</li><li>${t('7 days free. No card needed.')}</li><li>${t('Works on Android phones and on the web.')}</li><li>${t('In English, हिन्दी, తెలుగు, தமிழ், ಕನ್ನಡ and മലയാളം.')}</li></ul></div>${card}<div class="landing-demo"><video src="./landing/tirufix-demo.mp4" poster="./landing/demo-poster.jpg" controls preload="none" playsinline width="360" height="640" aria-label="${esc(t('Watch the 1-minute demo'))}"></video><div><h3>${t('Watch the 1-minute demo')}</h3><p>${t('Invoices, reminders, service jobs and reports, with a sample appliance business.')}</p><button class="button" type="button" data-start-trial>${t('Start your 7-day free trial')}</button></div></div></section>
    <section class="landing-section"><h2>${t('Everything a dealer needs')}</h2><div class="landing-features">${features.map(([icon, title, text]) => `<div class="landing-feature"><span class="metric-icon">${icon}</span><h3>${esc(title)}</h3><p>${esc(text)}</p></div>`).join('')}</div></section>
    <section class="landing-section"><h2>${t('See it in action')}</h2><div class="landing-shots">${shots.map(([file, alt]) => `<img src="./landing/${file}.jpg" alt="${esc(alt)}" width="432" height="768" loading="lazy">`).join('')}</div></section>
    <section class="landing-section" id="landing-pricing"><h2>${t('Simple pricing')}</h2><p class="landing-note">${t('One plan with every feature. Your technicians, shops and customers are included.')}</p><div class="landing-prices"><div class="landing-price"><span>${t('Monthly')}</span><strong>${t(planPrices.monthly)}</strong></div><div class="landing-price best"><span>${t('Yearly')}</span><strong>${t(planPrices.yearly)}</strong><small>${t('About two months free')}</small></div></div><button class="button landing-cta" type="button" data-start-trial>${t('Start your 7-day free trial')}</button></section>
    <footer class="landing-footer"><a href="${esc(supportLink(t('Hi TiruFix, I would like to know more about the app.')))}" target="_blank" rel="noopener">${t('WhatsApp us: +91 95501 31427')}</a><a href="./pricing.html">${t('Pricing')}</a><a href="./privacy.html">${t('Privacy policy')}</a><a href="./terms.html">${t('Terms of service')}</a><a href="${appLinks.play}" target="_blank" rel="noopener">${t('Get it on Google Play')}</a></footer>`;
}
function authBrand() {
  return `<div class="auth-brand"><div class="brand-mark">${icons.brand}</div><div><div class="brand-name">tirufix</div><div class="brand-caption">${t('SERVICE · SALES · STOCK')}</div></div></div>`;
}
function renderPasswordResetRequest(message = '') {
  appShell.hidden = true;
  authRoot.hidden = false;
  authRoot.className = 'auth-screen';
  authRoot.innerHTML = `<section class="auth-card">${authBrand()}<h1>${t('Reset your password')}</h1><p>${t("Enter your account email and we'll send you a link to choose a new password.")}</p>${message ? `<div class="auth-message" role="status">${esc(message)}</div>` : ''}<form class="auth-form" id="reset-form"><div class="field"><label for="reset-email">${t('Email')}</label><input id="reset-email" name="email" type="email" autocomplete="email" required></div><button class="button" type="submit">${t('Send reset link')}</button></form><button class="auth-switch" type="button" data-auth-mode="sign-in">${t('Back to sign in')}</button></section>`;
  authRoot.querySelector('[data-auth-mode]').addEventListener('click', () => renderAuth('sign-in'));
  authRoot.querySelector('#reset-form').addEventListener('submit', async event => {
    event.preventDefault();
    const email = new FormData(event.currentTarget).get('email').trim();
    event.currentTarget.querySelector('[type="submit"]').disabled = true;
    const { error } = await supabaseClient.auth.resetPasswordForEmail(email, webRedirectOption('redirectTo'));
    if (error) { renderPasswordResetRequest(error.message); return; }
    renderAuth('sign-in', t('If that email has an account, a password reset link is on its way.'));
  });
}
function renderSetPassword(session, linkType, message = '') {
  appShell.hidden = true;
  authRoot.hidden = false;
  authRoot.className = 'auth-screen';
  const invited = linkType === 'invite';
  authRoot.innerHTML = `<section class="auth-card">${authBrand()}<h1>${invited ? t('Set your password') : t('Choose a new password')}</h1><p>${invited ? t("Welcome! Choose a password for {email}. You'll use it to sign in on this and other devices.", { email: `<strong>${esc(session.user.email)}</strong>` }) : t('Choose a new password for {email}.', { email: `<strong>${esc(session.user.email)}</strong>` })}</p>${message ? `<div class="auth-message" role="alert">${esc(message)}</div>` : ''}<form class="auth-form" id="password-form"><div class="field"><label for="new-password">${t('New password')}</label><input id="new-password" name="password" type="password" autocomplete="new-password" minlength="8" required></div><div class="field"><label for="confirm-password">${t('Confirm password')}</label><input id="confirm-password" name="confirm" type="password" autocomplete="new-password" minlength="8" required></div><button class="button" type="submit">${t('Save password')}</button></form></section>`;
  authRoot.querySelector('#password-form').addEventListener('submit', async event => {
    event.preventDefault();
    const values = Object.fromEntries(new FormData(event.currentTarget).entries());
    if (values.password !== values.confirm) { renderSetPassword(session, linkType, t('The passwords do not match.')); return; }
    event.currentTarget.querySelector('[type="submit"]').disabled = true;
    const { error } = await supabaseClient.auth.updateUser({ password: values.password });
    if (error) { renderSetPassword(session, linkType, error.message); return; }
    // A password reset is the way back in when the other device is lost, so it signs out every
    // other device.
    if (linkType === 'recovery') await supabaseClient.auth.signOut({ scope: 'others' });
    await openAuthenticatedApp(session);
  });
}
function renderOrganizationSetup(message = '') {
  authRoot.hidden = false;
  appShell.hidden = true;
  authRoot.className = 'auth-screen';
  const userMetadata = authSession.user.user_metadata || {};
  authRoot.innerHTML = `<section class="auth-card">${authBrand()}<h1>${t('Finish business setup')}</h1><p>${t('Confirm the legal details for your organization before adding customers or issuing invoices.')}</p>${message ? `<div class="auth-message" role="alert">${esc(message)}</div>` : ''}<form class="auth-form" id="organization-form"><div class="field"><label for="organization-name">${t('Business name')}</label><input id="organization-name" name="name" required maxlength="160" value="${esc(userMetadata.organization_name || '')}"></div><div class="field"><label for="organization-gstin">${t('GSTIN (optional)')}</label><input id="organization-gstin" name="gstin" maxlength="15" value="${esc(userMetadata.gstin || '')}"></div><div class="field"><label for="organization-address">${t('Business address')}</label><input id="organization-address" name="address" maxlength="300"></div><div class="field"><label for="organization-state">${t('State')}</label><select id="organization-state" name="state">${stateOptions(stateFromGstin(userMetadata.gstin))}</select></div><div class="field"><label for="organization-phone">${t('Business phone')}</label><div class="phone-row"><input name="country_code" aria-label="${t('Country code')}" inputmode="tel" maxlength="5" value="${esc(splitPhone(userMetadata.phone).code)}"><input id="organization-phone" name="phone" type="tel" required inputmode="tel" maxlength="18" placeholder="98480 12345" value="${esc(splitPhone(userMetadata.phone).number)}"></div></div><div class="field"><label for="organization-referral">${t('Referral code (optional)')}</label><input id="organization-referral" name="referral" maxlength="6" autocapitalize="characters" value="${esc(savedReferral())}"></div><button class="button" type="submit">${t('Create workspace')}</button></form></section>`;
  authRoot.querySelector('#organization-form').addEventListener('submit', async event => {
    event.preventDefault();
    const phoneInput = event.currentTarget.querySelector('#organization-phone');
    const codeInput = event.currentTarget.querySelector('[name="country_code"]');
    if (!validPhone(joinPhone(codeInput.value, phoneInput.value))) {
      phoneInput.setCustomValidity(t('Enter a valid mobile number and country code.'));
      phoneInput.reportValidity();
      phoneInput.addEventListener('input', () => phoneInput.setCustomValidity(''), { once: true });
      return;
    }
    const values = Object.fromEntries(new FormData(event.currentTarget).entries());
    values.phone = joinPhone(values.country_code, values.phone);
    const { data: organizationId, error } = await supabaseClient.rpc('create_organization', { organization_name: values.name.trim(), organization_gstin: values.gstin.trim() || null });
    if (error) { renderOrganizationSetup(error.message); return; }
    try {
      await updateOrganization(supabaseClient, organizationId, { ...values, state: values.state || stateFromGstin(values.gstin) });
    } catch (detailsError) {
      toast(t('Workspace created, but the business details were not saved: {error}', { error: detailsError.message }));
    }
    if (values.referral.trim()) {
      try { await applyReferral(supabaseClient, values.referral); } catch (referralError) { toast(errorMessage(referralError, t('Not saved. Try again.'))); }
    }
    await openAuthenticatedApp(authSession);
  });
}
async function openAuthenticatedApp(session) {
  authSession = session;
  const { data: profileData, error: profileError } = await supabaseClient
    .from('profiles')
    .select('user_id, organization_id, role, full_name, login_email, phone, business_name, business_address, gstin, customer_id, active')
    .eq('user_id', session.user.id)
    .single();
  if (profileError) {
    if (openCachedWorkspace(session)) return;
    renderAuth('sign-in', t('Profile setup is not ready yet: {error}', { error: profileError.message }));
    return;
  }
  profile = profileData;
  if (!profile.active) { renderAuth('sign-in', t('This account has been disabled. Contact your organization owner.')); return; }
  if (!profile.organization_id) { renderOrganizationSetup(); return; }

  try {
    const { data: org, error: organizationError } = await supabaseClient
      .from('organizations')
      .select('*')
      .eq('id', profile.organization_id)
      .single();
    if (organizationError) throw organizationError;
    organization = org;
    data = await loadWorkspace(supabaseClient, profile);
    auditLog = profile.role === 'owner' ? await loadAuditLog(supabaseClient, profile.organization_id) : [];
    offlineSince = null;
    cacheWorkspace(session.user.id, { profile, organization, data });
  } catch (error) {
    if (openCachedWorkspace(session)) return;
    renderAuth('sign-in', errorMessage(error, t('Workspace could not be loaded')));
    return;
  }
  showWorkspace();
  loadSharedPhotos();
}
// Shared catalogue photos, and whether this user may change them. Both are optional extras, so a
// failure just leaves the icons.
function loadSharedPhotos() {
  loadCatalogPhotos(supabaseClient)
    .then(links => { catalogPhotoLinks = links; if (view === 'catalog') renderCatalog(); })
    .catch(() => {});
  isPlatformAdmin(supabaseClient)
    .then(admin => { platformAdmin = admin; if (view === 'catalog') renderCatalog(); })
    .catch(() => {});
}
// Without a network connection, show the last workspace synced to this device, read-only.
function openCachedWorkspace(session) {
  if (navigator.onLine) return false;
  const cached = cachedWorkspace(session.user.id);
  if (!cached) return false;
  ({ profile, organization, data } = cached.workspace);
  auditLog = [];
  offlineSince = cached.savedAt;
  showWorkspace();
  return true;
}
// The price tier an owner previews comes from browser storage and the role picker, so only the
// three real tiers are accepted.
const priceTiers = ['customer', 'technician', 'shop'];
function priceTier(value) { return priceTiers.includes(value) ? value : 'customer'; }
function showWorkspace() {
  roleView = profile.role === 'owner' ? priceTier(localStorage.getItem('clearflow-role')) : profile.role;
  document.getElementById('role-select').value = roleView;
  updateRoleControl();
  document.getElementById('user-name').textContent = profile.full_name || profile.login_email;
  document.getElementById('user-role').textContent = t(roleLabels[profile.role] || profile.role);
  document.getElementById('user-initials').textContent = initials(profile.full_name || profile.login_email);
  document.getElementById('signout-button').hidden = false;
  updateRoleAccess();
  authRoot.hidden = true;
  appShell.hidden = false;
  render();
  if (renewRequested) {
    renewRequested = false;
    window.history.replaceState(null, '', window.location.pathname);
    openAccountSettings();
  }
  if (deleteAccountRequested) {
    deleteAccountRequested = false;
    window.history.replaceState(null, '', window.location.pathname);
    openAccountSettings();
  }
}
function updateRoleAccess() {
  const allowedViews = {
    owner: ['overview', ...(isCounterBusiness() ? ['counter'] : []), 'customers', 'jobs', 'sales', 'catalog', ...(isWaterBusiness() ? ['deliveries'] : []), ...(isLabourBusiness() ? ['projects', 'labour'] : []), ...(isStaysBusiness() ? ['stays'] : []), ...(isTravelBusiness() ? ['travel'] : []), 'amc', 'purchases', 'accounts', 'feedback'],
    technician: ['overview', 'jobs', 'catalog', 'feedback'],
    shop: ['overview', 'catalog', 'feedback'],
    customer: ['overview', 'jobs', 'catalog', 'sales', 'feedback']
  }[profile?.role] || [];
  document.querySelectorAll('.nav-item[data-view]').forEach(button => { button.hidden = !allowedViews.includes(button.dataset.view); });
}
async function initializeApp() {
  if (!supabaseClient) { renderBackendConfigMessage(); return; }
  supabaseClient.auth.onAuthStateChange(event => {
    if (event === 'SIGNED_OUT') {
      authSession = null; profile = null; organization = null; data = emptyData; auditLog = []; offlineSince = null;
      clearCachedWorkspaces();
      document.getElementById('signout-button').hidden = true;
      renderAuth('sign-in');
    }
  });
  const { data: sessionData, error } = await supabaseClient.auth.getSession();
  const returningFromGoogle = sessionStorage.getItem(googleSignInFlag) === '1';
  sessionStorage.removeItem(googleSignInFlag);
  if (returningFromGoogle && (authLinkError || new URLSearchParams(window.location.search).get('error_description'))) {
    window.history.replaceState(null, '', window.location.pathname);
    renderAuth('sign-in', t('Google sign-in failed: {error}', { error: authLinkError || new URLSearchParams(window.location.search).get('error_description') }));
    return;
  }
  if (returningFromGoogle && sessionData.session) { await finishSignIn(sessionData.session); return; }
  if (authLinkType || authLinkError) window.history.replaceState(null, '', window.location.pathname + window.location.search);
  if (authLinkError) { renderAuth('sign-in', t('That email link could not be used: {error}. Ask your business owner for a new invitation, or use "Forgot password?".', { error: authLinkError })); return; }
  if (error) { renderAuth('sign-in', error.message); return; }
  if (sessionData.session && (authLinkType === 'invite' || authLinkType === 'recovery')) { renderSetPassword(sessionData.session, authLinkType); return; }
  if (sessionData.session) await openAuthenticatedApp(sessionData.session);
  else renderAuth('sign-in', deleteAccountRequested ? t('Sign in to delete your TiruFix account.') : renewRequested ? t('Sign in to renew your TiruFix plan.') : '');
}
function esc(value = '') { return String(value).replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]); }
// Whole rupees unless the amount has paise. Printed documents always show paise (see rupees).
function money(value) {
  const amount = Math.round((Number(value) || 0) * 100) / 100;
  return new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', minimumFractionDigits: Number.isInteger(amount) ? 0 : 2, maximumFractionDigits: 2 }).format(amount);
}
function date(value) { if (!value) return '—'; return new Intl.DateTimeFormat(dateLocale, { day: '2-digit', month: 'short', year: 'numeric' }).format(new Date(`${value}T00:00:00`)); }
function shortDate(value) { if (!value) return '—'; return new Intl.DateTimeFormat(dateLocale, { day: '2-digit', month: 'short' }).format(new Date(`${value}T00:00:00`)); }
function customer(id) { return data.customers.find(item => item.id === id) || { name: t('Unknown customer'), phone: '', address: '' }; }
function product(id) { return data.products.find(item => item.id === id) || { name: t('Removed product'), gst: 18 }; }
function price(productItem, role = roleView) { return productItem[role] ?? productItem.customer ?? 0; }
function initials(name = '') { return name.split(/\s+/).slice(0, 2).map(part => part[0] || '').join('').toUpperCase(); }
function setView(next) {
  const target = document.querySelector(`.nav-item[data-view="${next}"]`);
  if (!target || target.hidden) return;
  view = next; searchQuery = ''; photoLibraryOpen = false; appFeedbackOpen = false;
  document.querySelectorAll('.nav-item').forEach(button => button.classList.toggle('active', button.dataset.view === next));
  document.getElementById('crumb-title').textContent = t(viewTitles[next]);
  updateRoleControl();
  render();
  if (next === 'accounts' && profile?.role === 'owner' && !offlineSince) {
    loadAuditLog(supabaseClient, profile.organization_id)
      .then(rows => { auditLog = rows; if (view === 'accounts') render(); })
      .catch(error => reportClientError(supabaseClient, error, appVersion));
  }
}
// The owner's price-list preview only affects the catalogue, so keep it out of the top bar elsewhere.
function updateRoleControl() {
  document.getElementById('role-control').hidden = profile?.role !== 'owner' || view !== 'catalog';
}
// Plans: a free trial, then a paid plan bought here on the website. Without one the workspace is
// read-only (the database enforces this too). The Android app (mobile/) shows plan status as plain
// text only, as Google Play's consumption-only rule requires.
const planPrices = { monthly: msg('₹199 / month'), yearly: msg('₹1,999 / year') };
function planStatus() {
  // Older cached workspaces (before plans existed) have no trial date; treat them as active.
  if (!organization?.trial_ends_at) return { active: true };
  const now = Date.now();
  const paidUntil = organization.paid_until ? new Date(organization.paid_until) : null;
  if (paidUntil && paidUntil.getTime() > now) return { active: true, paid: true, until: paidUntil };
  const trialEnds = new Date(organization.trial_ends_at);
  if (trialEnds.getTime() > now) return { active: true, trial: true, until: trialEnds, daysLeft: Math.ceil((trialEnds.getTime() - now) / 86400000) };
  return { active: false };
}
function longDate(value) { return new Intl.DateTimeFormat(dateLocale, { day: '2-digit', month: 'short', year: 'numeric' }).format(value); }
function renewalHint() {
  return t('Choose a plan in My account to continue.');
}
const planEndedMessage = msg('This business’s plan has ended. You can still view and export records.');
// True (and explains why) when the plan has ended, so a form or action should not open.
function planBlocked() {
  if (planStatus().active) return false;
  toast(t(planEndedMessage));
  return true;
}
function planNotice() {
  const plan = planStatus();
  if (!plan.active) {
    const action = profile?.role === 'owner' ? renewalHint() : t('Ask the business owner to renew it.');
    return `<div class="notice plan-notice" role="status"><strong>${t('Plan ended.')}</strong> ${esc(t(planEndedMessage))} ${esc(action)}</div>`;
  }
  if (plan.trial && profile?.role === 'owner' && plan.daysLeft <= 3) {
    return `<div class="notice plan-notice" role="status"><strong>${esc(t('Free trial ends on {date}.', { date: longDate(plan.until) }))}</strong> ${esc(renewalHint())}</div>`;
  }
  return '';
}
function planSection() {
  if (profile.role !== 'owner') return '';
  const plan = planStatus();
  const status = plan.paid ? t('Active until {date} (renews automatically).', { date: longDate(plan.until) })
    : plan.trial ? t('Free trial until {date}.', { date: longDate(plan.until) })
      : t('Ended. The workspace is read-only.');
  const buy = !plan.paid
    ? `<span class="plan-buttons">${Object.entries(planPrices).map(([interval, label]) => `<button class="button secondary" type="button" data-action="buy-plan" data-interval="${interval}">${esc(t('Pay {price}', { price: t(label) }))}</button>`).join('')}</span>`
    : !plan.paid ? esc(renewalHint()) : '';
  return `<div class="notice"><strong>${t('Plan.')}</strong> ${esc(status)} ${buy}</div>${referralSection()}`;
}
// Owners share their code; a dealer they refer enters it. Every 10 referred businesses that pay
// earn the owner 1 free month (partners earn commission instead). Progress is filled in on open.
function referralSection() {
  const code = organization?.referral_code;
  if (profile.role !== 'owner' || !code) return '';
  const message = t('I use TiruFix for GST bills, service jobs and spare parts. Use my code {code} when you set up your business: {link}', { code, link: `${appLinks.website}?ref=${code}` });
  const canEnter = !organization.referred_by && !organization.paid_until && Date.now() - new Date(organization.created_at).getTime() < 14 * 86400000;
  const enter = canEnter ? `<div class="referral-enter"><label for="referral-input">${t('Have a code from another dealer?')}</label><input id="referral-input" maxlength="6" autocapitalize="characters"><button class="button secondary" type="button" data-action="apply-referral">${t('Apply')}</button></div>` : '';
  return `<div class="notice"><strong>${t('Refer a dealer')}.</strong> <span id="referral-progress"></span> ${t('Your referral code')}: <strong class="referral-code">${esc(code)}</strong> <a class="button secondary" href="https://wa.me/?text=${encodeURIComponent(message)}" target="_blank" rel="noopener">${t('Share on WhatsApp')}</a>${enter}</div>`;
}
async function showReferralProgress() {
  const slot = document.getElementById('referral-progress');
  if (!slot || offlineSince) return;
  try {
    const progress = referralProgress(await loadReferrals(supabaseClient));
    if (!slot.isConnected) return;
    const counts = t('{count} businesses joined with your code, {paying} paying.', { count: progress.signedUp, paying: progress.paying });
    slot.textContent = progress.partner ? counts
      : `${t('For every 10 businesses you refer that pay for a plan, you get 1 month free. 120 paying businesses = 1 year free.')} ${counts} ${t('{left} more for your next free month. Free months earned: {months}.', { left: progress.toNext, months: progress.months })}`;
  } catch { /* the code and share button still work without the counts */ }
}
async function enterReferral(button) {
  const code = document.getElementById('referral-input')?.value || '';
  if (!code.trim()) return;
  button.disabled = true;
  try {
    await applyReferral(supabaseClient, code);
    organization = { ...organization, referred_by: 'set' };
    button.closest('.referral-enter').remove();
    toast(t('Referral code saved'));
  } catch (error) { button.disabled = false; toast(errorMessage(error, t('Not saved. Try again.'))); }
}
async function buyPlan(button) {
  if (offlineSince) return;
  button.disabled = true;
  try {
    window.location.href = await startSubscription(supabaseClient, button.dataset.interval);
  } catch (error) {
    button.disabled = false;
    toast(errorMessage(error, t('The payment could not be started. Try again.')));
  }
}
function render() {
  if (profile) updateRoleAccess();
  document.getElementById('customer-count').textContent = data.customers.length;
  document.getElementById('jobs-count').textContent = data.jobs.filter(item => item.status !== 'Completed').length;
  if (appFeedbackOpen && platformAdmin) { renderAppFeedback(); return; }
  if (view === 'overview') renderOverview();
  if (view === 'customers') renderCustomers();
  if (view === 'jobs') renderJobs();
  if (view === 'sales') renderSales();
  if (view === 'catalog') renderCatalog();
  if (view === 'amc') renderAmc();
  if (view === 'purchases') renderPurchases();
  if (view === 'deliveries') { if (!deliveryDate) deliveryDate = isoToday(); renderDeliveries(); }
  if (view === 'labour') renderLabour();
  if (view === 'projects') renderProjects();
  if (view === 'stays') renderStays();
  if (view === 'travel') renderTravel();
  if (view === 'counter') renderCounter();
  if (view === 'accounts') renderAccounts();
  if (view === 'feedback') renderFeedback();
  const notice = planNotice();
  if (notice) page.insertAdjacentHTML('afterbegin', notice);
  if (profile?.role === 'owner' && organization && !validPhone(organization.phone)) {
    page.insertAdjacentHTML('afterbegin', `<div class="notice plan-notice" role="status"><strong>${t('Add your business phone')}</strong> ${esc(t('It is printed on your invoices and lets customers reach you.'))} <button class="button secondary" type="button" data-action="business-details">${t('Add phone number')}</button></div>`);
  }
  if (offlineSince) page.insertAdjacentHTML('afterbegin', `<div class="notice offline-notice" role="status"><strong>${t('Offline.')}</strong> ${esc(t('Showing data last synced {time}. Changes can be made once you are back online.', { time: new Date(offlineSince).toLocaleString(dateLocale, { dateStyle: 'medium', timeStyle: 'short' }) }))}</div>`);
}
window.addEventListener('online', () => { if (offlineSince && authSession) openAuthenticatedApp(authSession); });
async function save(collection, records) {
  if (!supabaseClient || !profile) throw new Error(t('Sign in before saving workspace data'));
  await saveWorkspaceRecords(supabaseClient, profile, collection, records, data.accounts);
}
function pageHead(kicker, title, subtitle, action = '') {
  return `<div class="page-head"><div><div class="eyebrow">${kicker}</div><h1>${title}</h1><p class="subhead">${subtitle}</p></div>${action}</div>`;
}
function metric(label, value, note, icon) {
  return `<div class="metric"><div class="metric-top"><span>${label}</span><span class="metric-icon">${icon}</span></div><div class="metric-value">${value}</div><div class="metric-note">${note}</div></div>`;
}
// The owner's first steps: a product, a customer and a first quotation or invoice (sample records
// don't count), with sample data to look around first. Hidden once done and no sample data is left.
function gettingStartedPanel() {
  const real = items => items.filter(item => !isSample(item.id));
  const hasSamples = [...data.customers, ...data.products, ...data.jobs].some(item => isSample(item.id));
  const steps = [
    { label: t('Add your first product'), done: real(data.products).length > 0, action: 'add-from-catalogue' },
    { label: t('Add your first customer'), done: real(data.customers).length > 0, action: 'new-customer' },
    { label: t('Create your first quotation or invoice'), done: data.documents.length > 0, action: 'new-sale' }
  ];
  const done = steps.filter(step => step.done).length;
  if (done === steps.length && !hasSamples) return '';
  const empty = !data.customers.length && !data.products.length;
  const sample = empty
    ? `<label class="sample-trade"><span>${t('Sample data for')}</span><select id="sample-trade">${sampleTrades.map(([key, label]) => `<option value="${key}" ${key === sampleTradeFor(organization?.business_types) ? 'selected' : ''}>${esc(t(label))}</option>`).join('')}</select></label><button class="button secondary" data-action="add-sample-data">${t('Add sample data')}</button><small>${esc(t('See how TiruFix works with a few example customers, products and jobs. You can remove them any time.'))}</small>`
    : hasSamples ? `<small>${esc(t('Sample data is in your app. Look around, then remove it when you add your own.'))}</small><button class="button secondary" data-action="remove-sample-data">${t('Remove sample data')}</button>` : '';
  return `<section class="setup-panel getting-started"><div class="setup-copy"><div class="eyebrow">${esc(t('{done} of {total} done', { done, total: steps.length }))}</div><h2>${t('Get started')}</h2><div class="progress"><span style="width:${Math.round(done / steps.length * 100)}%"></span></div><ol class="steps">${steps.map(step => `<li class="${step.done ? 'done' : ''}">${step.done ? `<span>${esc(step.label)}</span>` : `<button type="button" class="link-button" data-action="${step.action}">${esc(step.label)} →</button>`}</li>`).join('')}</ol></div><div class="setup-actions sample-actions">${sample}</div></section>`;
}
async function addSamples() {
  if (planBlocked()) return;
  const trade = document.getElementById('sample-trade')?.value || 'appliances';
  try { await addSampleData(supabaseClient, profile, trade); data = await loadWorkspace(supabaseClient, profile); render(); toast(t('Sample data added')); }
  catch (error) { toast(errorMessage(error, t('Could not add sample data. Try again.'))); }
}
async function removeSamples() {
  if (planBlocked()) return;
  if (!confirm(`${t('Remove sample data?')}\n${t('The example customers, products and jobs will be deleted. Your own records stay.')}`)) return;
  try {
    const kept = await removeSampleData(supabaseClient, profile.organization_id);
    data = await loadWorkspace(supabaseClient, profile); render();
    toast(kept ? t('Sample records used on a quotation or invoice stay, because the document needs them.') : t('Sample data removed'));
  } catch (error) { toast(errorMessage(error, t('Could not remove sample data. Try again.'))); }
}
function isoToday() {
  const now = new Date();
  return new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}
function whatsappButton(phone, text, label) {
  const link = whatsappLink(phone, text);
  return link ? `<a class="button secondary small-button" href="${esc(link)}" target="_blank" rel="noopener" aria-label="${esc(label)}">WhatsApp</a>` : '';
}
// Customers due for their regular service this week (or overdue) and unpaid invoices, each with a
// WhatsApp message ready to send.
function reminderPanels() {
  const today = isoToday();
  const business = organization?.name || '';
  const due = serviceDue(data.customers, data.jobs, today);
  const unpaid = unpaidInvoices(data.documents, today);
  const dueRows = due.slice(0, 8).map(({ customer: person, due: date, daysLeft }) => {
    const appliance = person.purifier || t('appliance');
    const when = daysLeft < 0 ? t('Overdue since {date}', { date: shortDate(date) }) : daysLeft === 0 ? t('Due today') : t('Due {date}', { date: shortDate(date) });
    const message = t('Hello {name}, your {appliance} service is due on {date}. Reply to book a visit. – {business}', { name: person.name, appliance, date: shortDate(date), business });
    return `<div class="reminder-row"><div><strong>${esc(person.name)}</strong><span class="${daysLeft < 0 ? 'late' : ''}">${esc(`${appliance} · ${when}`)}</span></div><div class="reminder-actions">${whatsappButton(person.phone, message, t('WhatsApp {name}', { name: person.name }))}<button class="button secondary small-button" data-schedule-service="${esc(person.id)}">${t('Schedule')}</button></div></div>`;
  }).join('');
  const total = unpaid.reduce((sum, entry) => sum + entry.amount, 0);
  const payRows = unpaid.slice(0, 8).map(({ doc, amount, daysOverdue }) => {
    const person = data.customers.find(item => item.id === doc.customerId);
    const name = person?.name || doc.buyer?.name || '';
    const message = t('Hello {name}, a friendly reminder that invoice {number} for {amount} is pending. Please pay at your convenience. – {business}', { name, number: doc.id, amount: money(amount), business });
    const when = daysOverdue > 0 ? t('{count} days overdue', { count: daysOverdue }) : t('Due {date}', { date: shortDate(doc.due || doc.date) });
    return `<div class="reminder-row"><div><strong>${esc(name)}</strong><span class="${daysOverdue > 0 ? 'late' : ''}">${esc(`${doc.id} · ${money(amount)} · ${when}`)}</span></div><div class="reminder-actions">${person ? whatsappButton(person.phone, message, t('Send payment reminder')) : ''}</div></div>`;
  }).join('');
  const renewals = amcRenewals(data.amc || [], today);
  const amcRows = renewals.slice(0, 8).map(({ contract, daysLeft }) => {
    const person = data.customers.find(item => item.id === contract.customerId);
    const when = daysLeft < 0 ? t('Ended {date}', { date: shortDate(contract.end) }) : t('Ends {date}', { date: shortDate(contract.end) });
    return `<div class="reminder-row"><div><strong>${esc(person?.name || t('Customer'))}</strong><span class="${daysLeft < 0 ? 'late' : ''}">${esc(`${contract.appliance || t('appliance')} · ${money(contract.amount)} · ${when}`)}</span></div><div class="reminder-actions">${person ? whatsappButton(person.phone, amcMessage(contract), t('Send renewal reminder')) : ''}<button class="button secondary small-button" data-renew-amc="${esc(contract.id)}">${t('Renew')}</button></div></div>`;
  }).join('');
  const panel = (title, note, rows, more) => `<section class="panel reminder-panel"><div class="panel-head"><div><div class="panel-title">${title}</div><div class="panel-note">${esc(note)}</div></div>${more}</div>${rows}</section>`;
  return (due.length || unpaid.length || renewals.length) ? `<div class="dash-grid reminders">${due.length ? panel(t('Service due'), t('{count} customers due this week or overdue', { count: due.length }), dueRows, '') : ''}${unpaid.length ? panel(t('Payments pending'), t('{amount} across {count} invoices · {overdue} overdue', { amount: money(total), count: unpaid.length, overdue: unpaid.filter(entry => entry.daysOverdue > 0).length }), payRows, `<button class="text-link" data-nav="sales">${t('View sales →')}</button>`) : ''}${renewals.length ? panel(t('AMC renewals'), t('{count} contracts ending soon or ended', { count: renewals.length }), amcRows, `<button class="text-link" data-nav="amc">${t('All contracts')} →</button>`) : ''}</div>` : '';
}
function renderOverview() {
  const currentDate = new Date();
  const month = new Intl.DateTimeFormat('sv-SE', { year: 'numeric', month: '2-digit' }).format(currentDate);
  const currentMonthLabel = new Intl.DateTimeFormat(getLanguage(), { month: 'long' }).format(currentDate);
  const monthDocs = data.documents.filter(doc => doc.type === 'Invoice' && doc.status !== 'Cancelled' && doc.date.startsWith(month));
  const monthTotal = monthDocs.reduce((sum, doc) => sum + totals(doc).grand, 0);
  const upcoming = [...data.jobs].filter(job => job.status !== 'Completed').sort((a, b) => a.date.localeCompare(b.date)).slice(0, 4);
  const monthlySales = Array.from({ length: 12 }, (_, index) => {
    const monthDate = new Date(currentDate.getFullYear(), currentDate.getMonth() - 11 + index, 1);
    const key = new Intl.DateTimeFormat('sv-SE', { year: 'numeric', month: '2-digit' }).format(monthDate);
    const label = new Intl.DateTimeFormat(getLanguage(), { month: 'short' }).format(monthDate);
    const total = data.documents.filter(doc => doc.type === 'Invoice' && doc.status !== 'Cancelled' && doc.date.startsWith(key)).reduce((sum, doc) => sum + totals(doc).grand, 0);
    return { label, total };
  });
  const chartMaximum = Math.max(1, ...monthlySales.map(item => item.total));
  const owner = profile.role === 'owner';
  const setupPanel = owner ? businessTypesPanel() + gettingStartedPanel() : '';
  const quickActions = owner
    ? `<button class="quick-action" data-action="new-customer">${icons.person}<span>${t('Add customer')}</span></button><button class="quick-action" data-action="new-job">${icons.service}<span>${t('Schedule service')}</span></button><button class="quick-action" data-action="new-sale">${icons.invoice}<span>${t('New quotation')}</span></button><button class="quick-action" data-nav="catalog">${icons.product}<span>${t('View catalogue')}</span></button>`
    : profile.role === 'technician'
      ? `<button class="quick-action" data-nav="jobs">${icons.service}<span>${t('Assigned jobs')}</span></button><button class="quick-action" data-nav="catalog">${icons.product}<span>${t('Parts pricing')}</span></button><button class="quick-action" data-nav="feedback">${icons.invoice}<span>${t('Report an issue')}</span></button>`
      : profile.role === 'shop'
        ? `<button class="quick-action" data-nav="catalog">${icons.product}<span>${t('Shop catalogue')}</span></button><button class="quick-action" data-nav="feedback">${icons.invoice}<span>${t('Contact support')}</span></button>`
        : `<button class="quick-action" data-nav="jobs">${icons.service}<span>${t('My service')}</span></button><button class="quick-action" data-nav="sales">${icons.invoice}<span>${t('My documents')}</span></button><button class="quick-action" data-nav="feedback">${icons.person}<span>${t('Send feedback')}</span></button>`;
        const canViewStock = owner || profile.role === 'technician';
        const productRows = data.products.filter(item => !isService(item)).slice(0, 4).map(item => `<div class="job-row"><div class="job-symbol">${icons.product}</div><div class="job-copy"><strong>${esc(item.name)}</strong><span>${esc(t(item.category))}${canViewStock ? ` · ${esc(t('{count} in stock', { count: item.stock }))}` : ''}</span></div>${canViewStock ? `<span class="status ${item.stock < 5 ? 'scheduled' : ''}">${item.stock < 5 ? t('Low stock') : t('In stock')}</span>` : ''}</div>`).join('') || `<div class="empty">${t('Add products to start tracking stock.')}</div>`;
  const jobRows = upcoming.length ? upcoming.map(job => {
    const person = customer(job.customerId);
    const statusClass = job.status.toLowerCase().replace(/\s+/g, '-');
    return `<div class="job-row"><div class="job-symbol">${icons.service}</div><div class="job-copy"><strong>${esc(person.name)}</strong><span>${esc(t(job.type))} · ${shortDate(job.date)} · ${esc(job.technician || t('Unassigned'))}</span></div><span class="status ${statusClass}">${esc(t(job.status))}</span></div>`;
  }).join('') : `<div class="empty">${t('No upcoming service jobs.')}</div>`;
  const activity = data.documents.slice(0, 3).map(doc => {
    const values = { id: `<strong>${esc(doc.id)}</strong>`, name: esc(customer(doc.customerId).name) };
    return `<div class="feed-line"><span class="feed-dot"></span><div class="feed-text">${doc.type === 'Invoice' ? t('{id} invoice for {name}', values) : t('{id} quotation for {name}', values)}<span class="feed-time">${shortDate(doc.date)} · ${money(totals(doc).grand)}</span></div></div>`;
  }).join('');
  page.innerHTML = `${pageHead(new Intl.DateTimeFormat(getLanguage(), { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(currentDate), esc(t('Good morning, {name}', { name: profile.full_name?.split(/\s+/)[0] || t('there') })), t('Here’s what’s happening across your business today.'), owner ? `<button class="button" data-action="new-sale">${icons.plus} ${t('Create quotation')}</button>` : '')}
    <div class="metrics">${metric(esc(t('{month} sales', { month: currentMonthLabel })), money(monthTotal), `<b>${t('Invoice total')}</b> · ${t('this month')}`, icons.invoice)}${metric(t('Active customers'), data.customers.length, `<b>${t('Customer records')}</b> · ${t('all locations')}`, icons.person)}${metric(t('Open service jobs'), data.jobs.filter(item => item.status !== 'Completed').length, `<b>${t('Scheduled and in progress')}</b>`, icons.service)}${metric(t('Products in catalogue'), data.products.length, `<b>${t('Goods and services')}</b>`, icons.product)}</div>${setupPanel}
    <div class="dash-grid"><section class="panel"><div class="panel-head"><div><div class="panel-title">${t('Sales overview')}</div><div class="panel-note">${t('Invoice value · last 12 months')}</div></div><button class="text-link" data-nav="sales">${t('View sales →')}</button></div><div class="chart-wrap"><div class="chart-summary"><strong>${money(monthTotal)}</strong><span>${esc(currentMonthLabel)}</span></div><div class="chart">${monthlySales.map((item, index) => `<div class="bar-group"><div class="bar ${index === 11 ? 'current' : ''}" style="height:${Math.max(3, Math.round(item.total / chartMaximum * 100))}%" title="${esc(item.label)}: ${money(item.total)}"></div><span class="bar-label">${esc(item.label)}</span></div>`).join('')}</div><div class="chart-legend"><span class="legend-dot"></span>${t('Revenue from invoices')}</div></div></section>
      <section class="panel"><div class="panel-head"><div><div class="panel-title">${t('Upcoming service')}</div><div class="panel-note">${t('Next scheduled visits')}</div></div><button class="text-link" data-nav="jobs">${t('All jobs →')}</button></div><div class="job-list">${jobRows}</div></section></div>
    <div class="lower-grid"><section class="panel"><div class="panel-head"><div><div class="panel-title">${t('Quick actions')}</div><div class="panel-note">${t('Common tasks, one tap away')}</div></div></div><div class="quick-grid">${quickActions}</div></section><section class="panel"><div class="panel-head"><div><div class="panel-title">${t('Recent activity')}</div><div class="panel-note">${t('Latest quotations and invoices')}</div></div>${owner ? `<button class="text-link" data-nav="sales">${t('View all →')}</button>` : ''}</div><div class="feed">${activity || `<div class="empty">${t('No recent sales activity.')}</div>`}</div></section></div>
    ${canViewStock ? `<section class="panel" style="margin-top:16px"><div class="panel-head"><div><div class="panel-title">${t('Stock watch')}</div><div class="panel-note">${t('Popular parts and current availability')}</div></div><button class="text-link" data-nav="catalog">${t('Full catalogue →')}</button></div><div class="job-list">${productRows}</div></section>` : ''}
    ${owner ? reminderPanels() : ''}`;
}
function renderCustomers() {
  const owner = profile.role === 'owner';
  const filtered = data.customers.filter(item => `${item.name} ${item.phone} ${item.address} ${item.id}`.toLowerCase().includes(searchQuery.toLowerCase()));
  page.innerHTML = `${pageHead(t('Customer relationships'), t('Customers'), esc(t('{count} customer records · installation and contact details', { count: data.customers.length })), owner ? `<button class="button" data-action="new-customer">${icons.plus} ${t('Add customer')}</button>` : '')}
    <div class="toolbar"><div class="search">${icons.search}<input data-search placeholder="${esc(t('Search name, phone, address…'))}" value="${esc(searchQuery)}"></div><select class="filter-select" id="customer-type-filter"><option value="All">${t('All customer types')}</option><option value="Residential">${t('Residential')}</option><option value="Commercial">${t('Commercial')}</option><option value="Apartment">${t('Apartment')}</option></select></div>
    <section class="panel table-panel"><div class="table-scroll"><table><thead><tr><th>${t('Customer')}</th><th>${t('Phone')}</th><th>${t('Customer type')}</th><th>${t('Installed unit')}</th><th>${t('Installation date')}</th><th>${t('Address')}</th>${owner ? '<th></th>' : ''}</tr></thead><tbody>${filtered.length ? filtered.map(item => `<tr><td><div class="person-cell"><span class="mini-avatar">${initials(item.name)}</span><div><strong>${esc(item.name)}</strong><div class="muted-cell">${esc(item.id)} · ${esc(item.email || t('No email'))}</div></div></div></td><td><a class="call-link" href="tel:${esc(item.phone.replace(/\s/g, ''))}">${esc(item.phone)}</a></td><td>${esc(t(item.type))}</td><td>${esc(item.purifier || t('Not recorded'))}</td><td>${date(item.installed)}</td><td>${esc(item.address)}</td>${owner ? `<td><button class="row-action" data-edit-customer="${esc(item.id)}" aria-label="${esc(t('Edit {name}', { name: item.name }))}" title="${esc(t('Edit customer'))}">✎</button></td>` : ''}</tr>`).join('') : `<tr><td colspan="${owner ? 7 : 6}" class="empty">${t('No matching customers.')}</td></tr>`}</tbody></table></div></section>`;
  bindSearch();
  document.getElementById('customer-type-filter').addEventListener('change', event => {
    const selected = event.target.value;
    page.querySelectorAll('tbody tr').forEach(row => { row.hidden = selected !== 'All' && row.children[2]?.textContent !== t(selected); });
  });
}
function renderJobs() {
  const owner = profile.role === 'owner';
  const technician = profile.role === 'technician';
  const filtered = data.jobs.filter(item => `${item.id} ${item.type} ${t(item.type)} ${item.technician} ${customer(item.customerId).name} ${item.status} ${t(item.status)}`.toLowerCase().includes(searchQuery.toLowerCase()));
  page.innerHTML = `${pageHead(t('Installations & aftercare'), t('Service jobs'), esc(t('{count} job records · {open} still open', { count: data.jobs.length, open: data.jobs.filter(item => item.status !== 'Completed').length })), owner ? `<button class="button" data-action="new-job">${icons.plus} ${t('Schedule service')}</button>` : '')}
    <div class="toolbar"><div class="search">${icons.search}<input data-search placeholder="${esc(t('Search customer, job or technician…'))}" value="${esc(searchQuery)}"></div><select class="filter-select" id="job-status-filter"><option value="All">${t('All statuses')}</option><option value="Scheduled">${t('Scheduled')}</option><option value="In progress">${t('In progress')}</option><option value="Completed">${t('Completed')}</option></select></div>
    <section class="panel table-panel"><div class="table-scroll"><table><thead><tr><th>${t('Job ID')}</th><th>${t('Customer')}</th><th>${t('Contact')}</th><th>${t('Service type')}</th><th>${t('Visit date')}</th><th>${t('Technician')}</th><th>${t('Status')}</th>${owner || technician ? '<th></th>' : ''}</tr></thead><tbody>${filtered.length ? filtered.map(item => `<tr><td><strong>${esc(item.id)}</strong></td><td class="job-customer">${esc(customer(item.customerId).name)}</td><td><a class="call-link" href="tel:${esc(customer(item.customerId).phone.replace(/\s/g, ''))}">${esc(customer(item.customerId).phone)}</a></td><td>${esc(t(item.type))}</td><td>${date(item.date)}</td><td>${esc(item.technician || t('Unassigned'))}</td><td><span class="status ${item.status.toLowerCase().replace(/\s+/g, '-')}">${esc(t(item.status))}</span></td>${owner || technician ? `<td><button class="row-action" data-edit-job="${esc(item.id)}" aria-label="${esc(technician ? t('Update job {id}', { id: item.id }) : t('Edit job {id}', { id: item.id }))}" title="${esc(technician ? t('Update job') : t('Edit job'))}">✎</button></td>` : ''}</tr>`).join('') : `<tr><td colspan="${owner || technician ? 8 : 7}" class="empty">${t('No matching service jobs.')}</td></tr>`}</tbody></table></div></section>`;
  bindSearch();
  document.getElementById('job-status-filter').addEventListener('change', event => {
    const selected = event.target.value;
    page.querySelectorAll('tbody tr').forEach(row => { row.hidden = selected !== 'All' && row.children[6]?.textContent.trim() !== t(selected); });
  });
}
function totals(doc) {
  const bill = taxBreakup(doc.items, { gstEnabled: doc.gst });
  return { subtotal: bill.taxable, gst: Math.round((bill.total - bill.taxable) * 100) / 100, grand: bill.total };
}
const documentStatuses = { Invoice: ['Pending', 'Paid', 'Cancelled'], Quotation: ['Draft', 'Sent', 'Cancelled'], 'Credit note': ['Issued', 'Cancelled'] };
function documentStatus(doc, owner) {
  if (!owner || doc.status === 'Cancelled') return `<span class="status ${doc.status.toLowerCase()}">${esc(t(doc.status))}</span>`;
  return `<select class="filter-select" data-doc-status="${esc(doc.id)}" aria-label="${esc(t('Update status for {id}', { id: doc.id }))}">${documentStatuses[doc.type].map(status => `<option value="${status}" ${doc.status === status ? 'selected' : ''}>${t(status)}</option>`).join('')}</select>`;
}
function renderSales() {
  const owner = profile.role === 'owner';
  // Tab values are kept in English (salesTab); only their labels are translated.
  const tabs = [msg('All documents'), msg('Quotations'), msg('Invoices'), msg('Credit notes')];
  let docs = [...data.documents].sort((a, b) => b.date.localeCompare(a.date));
  if (salesTab === 'Quotations') docs = docs.filter(doc => doc.type === 'Quotation');
  if (salesTab === 'Invoices') docs = docs.filter(doc => doc.type === 'Invoice');
  if (salesTab === 'Credit notes') docs = docs.filter(doc => doc.type === 'Credit note');
  page.innerHTML = `${pageHead(t('Quotes, billing & tax'), t('Sales & invoices'), t('Prepare quotations and invoices with GST or as non-GST documents.'), owner ? `<div class="head-actions"><button class="button secondary" data-action="export-invoices">${t('Export invoices')}</button><button class="button" data-action="new-sale">${icons.plus} ${t('New document')}</button></div>` : '')}
    <div class="notice"><strong>${t('Tax options:')}</strong> ${t('choose GST-inclusive billing (product tax rates apply) or a non-GST document when creating a quotation or invoice.')}</div>
    <section class="panel table-panel"><div class="tabs">${tabs.map(tab => `<button class="tab ${salesTab === tab ? 'active' : ''}" data-sales-tab="${tab}">${t(tab)}</button>`).join('')}</div><div class="table-scroll"><table><thead><tr><th>${t('Document')}</th><th>${t('Customer')}</th><th>${t('Date')}</th><th>${t('Due date')}</th><th>${t('Tax')}</th><th>${t('Amount')}</th><th>${t('Status')}</th><th></th></tr></thead><tbody>${docs.length ? docs.map(doc => `<tr><td><strong>${esc(doc.id)}</strong><div class="muted-cell">${esc(t(doc.type))}${doc.originalId ? ` · ${esc(t('against {id}', { id: doc.originalId }))}` : ''}</div></td><td>${esc(customer(doc.customerId).name)}</td><td>${date(doc.date)}</td><td>${date(doc.due)}</td><td>${doc.gst ? t('GST') : t('No GST')}</td><td><strong>${money(totals(doc).grand)}</strong>${paymentNote(doc)}</td><td>${documentStatus(doc, owner)}</td><td><div class="reminder-actions">${owner && doc.type === 'Quotation' && doc.status !== 'Cancelled' ? `<button class="button secondary small-button" data-make-invoice="${esc(doc.id)}">${t('Make invoice')}</button>` : ''}${owner && doc.type === 'Invoice' && (doc.status === 'Pending' || doc.payments?.length) ? `<button class="button secondary small-button" data-payments="${esc(doc.id)}">${t('Payments')}</button>` : ''}${owner && doc.type === 'Invoice' && doc.status !== 'Cancelled' && returnable(doc, data.documents).length ? `<button class="row-action" data-return-items="${esc(doc.id)}" aria-label="${esc(t('Return items on {id}', { id: doc.id }))}" title="${esc(t('Return items'))}">${icons.undo}</button>` : ''}<button class="row-action" data-print-doc="${esc(doc.id)}" aria-label="${esc(t('Print {id}', { id: doc.id }))}" title="${esc(t('Print document'))}">${icons.download}</button></div></td></tr>`).join('') : `<tr><td colspan="8" class="empty">${t('No documents in this view yet.')}</td></tr>`}</tbody></table></div></section>`;
}
// Under an invoice's amount: what has been paid so far and what is still due.
function paymentNote(doc) {
  if (doc.type !== 'Invoice' || doc.status === 'Cancelled') return '';
  const paid = amountPaid(doc);
  const due = amountDue(doc);
  const returned = doc.credited ? `<div class="muted-cell">${esc(t('{amount} returned', { amount: money(doc.credited) }))}</div>` : '';
  if (!paid || !due) return returned;
  return `${returned}<div class="muted-cell">${esc(t('{paid} paid · {due} due', { paid: money(paid), due: money(due) }))}</div>`;
}
// An invoice's payments: an advance, part payments or the rest, each with how it was paid. Saving a
// payment that covers what is due marks the invoice Paid.
function openPaymentsForm(doc) {
  if (profile.role !== 'owner' || !doc) return;
  if (planBlocked()) return;
  const due = amountDue(doc);
  const total = totals(doc).grand;
  const rows = (doc.payments || []).map(payment => `<li><span>${date(payment.date)} · ${esc(t(payment.method))}${payment.note ? ` · ${esc(payment.note)}` : ''}</span><strong>${money(payment.amount)}</strong><button type="button" class="row-action" data-delete-payment="${esc(payment.id)}" aria-label="${esc(t('Delete payment'))}" title="${esc(t('Delete payment'))}">${icons.close}</button></li>`).join('');
  const summary = `<div class="invoice-total"><div><span>${t('Invoice total')}</span><strong>${money(total)}</strong></div>${doc.credited ? `<div><span>${t('Returns (credit notes)')}</span><strong>−${money(doc.credited)}</strong></div>` : ''}<div><span>${t('Paid so far')}</span><strong>${money(amountPaid(doc))}</strong></div><div class="grand"><span>${t('Still due')}</span><strong>${money(due)}</strong></div></div>`;
  const history = rows ? `<ol class="report-list payment-list">${rows}</ol>` : `<p class="panel-note">${esc(t('No payments recorded yet.'))}</p>`;
  const form = due > 0
    ? `<div class="form-grid"><div class="field"><label for="pay-amount">${t('Amount received (₹) *')}</label><input id="pay-amount" name="amount" type="number" min="0.01" step="any" required value="${due}"></div><div class="field"><label for="pay-date">${t('Date')}</label><input id="pay-date" name="date" type="date" required value="${isoToday()}" max="${isoToday()}"></div><div class="field"><label for="pay-method">${t('Paid by')}</label><select id="pay-method" name="method">${paymentMethods.map(method => `<option value="${method}">${t(method)}</option>`).join('')}</select></div><div class="field"><label for="pay-note">${t('Note')}</label><input id="pay-note" name="note" maxlength="200" placeholder="${esc(t('e.g. advance, UPI ref'))}"></div></div>`
    : `<p class="panel-note">${esc(t('This invoice is fully paid.'))}</p>`;
  showModal(t('Payments for {id}', { id: doc.id }), customer(doc.customerId).name, `${summary}${history}${form}`, due > 0 ? t('Save payment') : t('Done'), due > 0 ? async values => {
    const amount = Math.round(Number(values.get('amount')) * 100) / 100;
    if (!(amount > 0)) throw new Error(t('Enter an amount above zero.'));
    if (amount > due + 0.5) throw new Error(t('That is more than the {due} still due.', { due: money(due) }));
    await recordPayment(supabaseClient, { id: `PAY-${crypto.randomUUID().slice(0, 8).toUpperCase()}`, documentId: doc.id, amount, date: String(values.get('date')), method: String(values.get('method')), note: String(values.get('note') || ''), settles: amount >= due - 0.5 });
    data = await loadWorkspace(supabaseClient, profile);
    closeModal(); render();
    toast(amount >= due - 0.5 ? t('{id} is fully paid', { id: doc.id }) : t('Payment saved. {due} still due.', { due: money(Math.round((due - amount) * 100) / 100) }));
  } : closeModal);
}
// Goods a customer sends back against an invoice: choose how many of each item, and a credit note is
// issued at the invoice's prices. The goods go back into stock and the invoice's balance comes down.
function openReturnForm(doc) {
  if (profile.role !== 'owner' || !doc) return;
  if (planBlocked()) return;
  const items = returnable(doc, data.documents);
  if (!items.length) { toast(t('Everything on {id} has already been returned.', { id: doc.id })); return; }
  const rows = items.map((item, index) => `<div class="field"><label for="return-${index}">${esc(item.name)} <small>${esc(t('up to {qty} {unit} · {price} each', { qty: item.qty, unit: t(item.unit), price: money(item.price) }))}</small></label><input id="return-${index}" name="qty-${index}" type="number" min="0" max="${item.qty}" step="any" value="0"></div>`).join('');
  const body = `<p class="panel-note">${esc(t('Enter how many of each item came back. A credit note is made at the invoice’s prices, the items go back into stock and the invoice balance comes down.'))}</p><div class="form-grid">${rows}<div class="field"><label for="return-date">${t('Date')}</label><input id="return-date" name="date" type="date" required value="${isoToday()}" min="${doc.date}" max="${isoToday()}"></div><div class="field"><label for="return-reason">${t('Reason')}</label><input id="return-reason" name="reason" maxlength="200" placeholder="${esc(t('e.g. unsold cases, damaged, wrong item'))}"></div></div>`;
  showModal(t('Return items on {id}', { id: doc.id }), customer(doc.customerId).name, body, t('Make credit note'), async values => {
    const chosen = items.map((item, index) => ({ productId: item.productId, qty: Math.round(Number(values.get(`qty-${index}`) || 0) * 1000) / 1000, left: item.qty, name: item.name })).filter(item => item.qty > 0);
    if (!chosen.length) throw new Error(t('Enter how many came back for at least one item.'));
    const over = chosen.find(item => item.qty > item.left);
    if (over) throw new Error(t('Only {qty} of {name} can still be returned.', { qty: over.left, name: over.name }));
    const id = await createCreditNote(supabaseClient, { invoiceId: doc.id, date: String(values.get('date')), reason: String(values.get('reason') || '').trim(), items: chosen.map(({ productId, qty }) => ({ productId, qty })) });
    data = await loadWorkspace(supabaseClient, profile);
    // Returns that clear what was left to pay settle the invoice.
    const invoice = data.documents.find(item => item.id === doc.id);
    if (invoice?.status === 'Pending' && amountDue(invoice) <= 0.5) { await setSalesDocumentStatus(supabaseClient, invoice.id, 'Paid'); invoice.status = 'Paid'; }
    closeModal(); render();
    toast(t('Credit note {id} made. Items are back in stock.', { id }));
  });
}
async function removePayment(id) {
  if (planBlocked()) return;
  if (!confirm(t('Delete this payment? Use it only for a payment recorded by mistake.'))) return;
  try { await deletePayment(supabaseClient, id); data = await loadWorkspace(supabaseClient, profile); closeModal(); render(); toast(t('Payment deleted')); }
  catch (error) { toast(errorMessage(error, t('Try again.'))); }
}
// AMC contracts (yearly maintenance contracts) for the owner: running, due for renewal, or all.
// The same records as the app's AMC screen.
const amcFilters = [msg('Running'), msg('Renewal due'), msg('All')];
function amcStatus(item, today, due) {
  if (item.status === 'Cancelled') return ['cancelled', t('Cancelled')];
  if (item.end < today) return ['overdue', t('Ended')];
  if (due.has(item.id)) return ['scheduled', t('Renewal due')];
  if (item.start > today) return ['sent', t('Starts {date}', { date: shortDate(item.start) })];
  return ['', t('Running')];
}
function amcMessage(item) {
  const person = data.customers.find(entry => entry.id === item.customerId);
  return t('Hello {name}, your {appliance} AMC ends on {date}. Renew for {amount} to keep free service visits. – {business}', { name: person?.name || '', appliance: item.appliance || t('appliance'), date: date(item.end), amount: money(item.amount), business: organization?.name || '' });
}
function renderAmc() {
  const contracts = data.amc || [];
  const today = isoToday();
  const due = new Set(amcRenewals(contracts, today).map(entry => entry.contract.id));
  const matches = (item, filter) => filter === 'All' || (filter === 'Running' ? amcActive(item, today) : due.has(item.id));
  const query = searchQuery.toLowerCase();
  const shown = contracts.filter(item => matches(item, amcFilter) && `${customer(item.customerId).name} ${item.appliance} ${item.id}`.toLowerCase().includes(query)).sort((a, b) => a.end.localeCompare(b.end));
  page.innerHTML = `${pageHead(t('Yearly maintenance'), t('AMC contracts'), t('Yearly maintenance contracts and renewals'), `<button class="button" data-action="new-amc">${icons.plus} ${t('New AMC contract')}</button>`)}
    <div class="toolbar"><div class="search">${icons.search}<input data-search placeholder="${esc(t('Search customer or appliance…'))}" value="${esc(searchQuery)}"></div></div>
    <section class="panel table-panel"><div class="tabs">${amcFilters.map(filter => `<button class="tab ${amcFilter === filter ? 'active' : ''}" data-amc-filter="${filter}">${esc(`${t(filter)} (${contracts.filter(item => matches(item, filter)).length})`)}</button>`).join('')}</div><div class="table-scroll"><table><thead><tr><th>${t('Customer')}</th><th>${t('Appliance')}</th><th>${t('Period')}</th><th>${t('Amount')}</th><th>${t('Visits used')}</th><th>${t('Status')}</th><th></th></tr></thead><tbody>${shown.length ? shown.map(item => {
      const person = customer(item.customerId);
      const [statusClass, statusLabel] = amcStatus(item, today, due);
      return `<tr><td><strong>${esc(person.name)}</strong><div class="muted-cell">${esc(person.phone)}</div></td><td>${esc(item.appliance || '—')}</td><td>${date(item.start)} – ${date(item.end)}</td><td><strong>${money(item.amount)}</strong></td><td>${esc(t('{used} of {total}', { used: item.visitsUsed, total: item.visits }))}</td><td><span class="status ${statusClass}">${esc(statusLabel)}</span></td><td><div class="reminder-actions">${due.has(item.id) ? whatsappButton(person.phone, amcMessage(item), t('Send renewal reminder')) : ''}<button class="row-action" data-edit-amc="${esc(item.id)}" aria-label="${esc(t('Edit contract'))}" title="${esc(t('Edit contract'))}">✎</button></div></td></tr>`;
    }).join('') : `<tr><td colspan="7" class="empty">${contracts.length ? t('No contracts here.') : t('No AMC contracts yet. Add your first one.')}</td></tr>`}</tbody></table></div></section>`;
  bindSearch();
}
// One year from the start date, ending the day before (25 Nov 2026 to 24 Nov 2027).
function yearFrom(start) {
  const end = new Date(`${addMonths(start, 12)}T00:00:00Z`);
  end.setUTCDate(end.getUTCDate() - 1);
  return end.toISOString().slice(0, 10);
}
// A new contract (a year from today), an existing one, or the renewal of one for the next year.
function openAmcForm(existing, renewing) {
  if (profile.role !== 'owner') return;
  if (planBlocked()) return;
  if (!data.customers.length) { toast(t('An AMC contract is for one of your customers.')); return; }
  const base = existing || (renewing && amcRenewal(renewing)) || {};
  const start = base.start || isoToday();
  const title = existing ? t('AMC contract') : renewing ? t('Renew AMC') : t('New AMC contract');
  const extra = existing && existing.status !== 'Cancelled'
    ? `<div class="field full amc-extra"><button type="button" class="button secondary" data-renew-amc="${esc(existing.id)}">${t('Renew for next year')}</button><button type="button" class="button secondary danger-text" data-cancel-amc="${esc(existing.id)}">${t('Cancel contract')}</button></div>` : '';
  showModal(title, t('To bill the contract, make an invoice for it in Sales.'), `<div class="form-grid"><div class="field full"><label for="customerId">${t('Customer *')}</label><select id="customerId" name="customerId" required><option value="">${t('Choose customer')}</option>${customerOptions(base.customerId)}</select></div><div class="field full"><label for="appliance">${t('Appliance / model')}</label><input id="appliance" name="appliance" maxlength="160" placeholder="${esc(t('e.g. Kent RO, LG 1.5 ton AC'))}" value="${esc(base.appliance || '')}"></div><div class="field"><label for="start">${t('Starts on')}</label><input id="start" name="start" type="date" required value="${esc(start)}"></div><div class="field"><label for="end">${t('Ends on')}</label><input id="end" name="end" type="date" required value="${esc(base.end || yearFrom(start))}"></div><div class="field"><label for="amount">${t('Amount (₹) *')}</label><input id="amount" name="amount" type="number" min="0" step="0.01" required placeholder="1500" value="${base.amount ?? ''}"></div><div class="field"><label for="visits">${t('Visits included')}</label><input id="visits" name="visits" type="number" min="0" max="52" required value="${base.visits ?? 3}"></div>${existing ? `<div class="field"><label for="visitsUsed">${t('Visits used')}</label><input id="visitsUsed" name="visitsUsed" type="number" min="0" max="52" value="${existing.visitsUsed}"></div>` : ''}<div class="field full"><label for="notes">${t('Notes')}</label><textarea id="notes" name="notes" maxlength="500" placeholder="${esc(t('What is covered, for example filters and service, not spare parts'))}">${esc(base.notes || '')}</textarea></div>${extra}</div>`, existing ? t('Save changes') : renewing ? t('Save renewal') : t('Add contract'), async form => {
    const value = Object.fromEntries(form.entries());
    const visits = Number(value.visits);
    if (value.end < value.start) throw new Error(t('The end date must be after the start date.'));
    if (!Number.isInteger(visits) || visits < 0 || visits > 52) throw new Error(t('Visits included must be between 0 and 52.'));
    const next = { id: existing?.id || `AMC-${crypto.randomUUID().slice(0, 8).toUpperCase()}`, customerId: value.customerId, appliance: value.appliance.trim(), start: value.start, end: value.end, amount: Number(value.amount), visits, visitsUsed: Math.min(Number(value.visitsUsed) || 0, visits), notes: value.notes.trim(), status: existing?.status || 'Active' };
    await saveAmc(next);
    closeModal(); render(); toast(existing ? t('Contract updated') : renewing ? t('Contract renewed') : t('Contract added'));
  });
  // The appliance follows the chosen customer's installed unit, and the end date a year from the start.
  const form = document.getElementById('active-form');
  form.elements.customerId.addEventListener('change', event => { if (!form.elements.appliance.value) form.elements.appliance.value = customer(event.target.value).purifier || ''; });
  form.elements.start.addEventListener('change', event => { if (!form.elements.end.value || form.elements.end.value <= event.target.value) form.elements.end.value = yearFrom(event.target.value); });
}
async function saveAmc(next) {
  await save('amc', [next]);
  const contracts = data.amc || [];
  data.amc = contracts.some(item => item.id === next.id) ? contracts.map(item => item.id === next.id ? next : item) : [...contracts, next];
}
async function cancelAmc(id) {
  const item = (data.amc || []).find(entry => entry.id === id);
  if (!item || !confirm(`${t('Cancel this contract?')}\n${t('It stays in the list as cancelled and is no longer reminded for renewal.')}`)) return;
  try { await saveAmc({ ...item, status: 'Cancelled' }); closeModal(); render(); toast(t('Contract cancelled')); }
  catch (error) { toast(errorMessage(error, t('Save failed. Try again.'))); }
}
// Bills from suppliers, newest first. Saving one adds its quantities to stock; deleting it takes
// them off again.
function renderPurchases() {
  const bills = [...(data.purchases || [])].sort((a, b) => b.date.localeCompare(a.date));
  const supplierName = id => (data.suppliers || []).find(item => item.id === id)?.name || t('Supplier');
  const query = searchQuery.toLowerCase();
  const shown = bills.filter(bill => `${supplierName(bill.supplierId)} ${bill.billNumber} ${bill.items.map(line => product(line.productId).name).join(' ')}`.toLowerCase().includes(query));
  page.innerHTML = `${pageHead(t('Stock in'), t('Purchases'), t('Saving a purchase bill adds its quantities to stock. GST paid on purchases shows in the Business report.'), `<button class="button" data-action="new-purchase">${icons.plus} ${t('New purchase bill')}</button>`)}
    <div class="toolbar"><div class="search">${icons.search}<input data-search placeholder="${esc(t('Search supplier, bill or product…'))}" value="${esc(searchQuery)}"></div></div>
    <section class="panel table-panel"><div class="table-scroll"><table><thead><tr><th>${t('Supplier')}</th><th>${t('Bill date')}</th><th>${t('Items')}</th><th>${t('GST paid')}</th><th>${t('Total')}</th><th></th></tr></thead><tbody>${shown.length ? shown.map(bill => {
      const total = purchaseTotals(bill);
      return `<tr><td><strong>${esc(supplierName(bill.supplierId))}</strong>${bill.billNumber ? `<div class="muted-cell">${esc(`${t('Bill')} ${bill.billNumber}`)}</div>` : ''}</td><td>${date(bill.date)}</td><td>${esc(bill.items.map(line => `${product(line.productId).name} × ${line.qty}`).join(', '))}</td><td>${bill.gst ? money(total.tax) : t('No GST')}</td><td><strong>${money(total.total)}</strong></td><td><button class="row-action" data-delete-purchase="${esc(bill.id)}" aria-label="${esc(t('Delete this purchase bill?'))}" title="${esc(t('Delete'))}">${icons.close}</button></td></tr>`;
    }).join('') : `<tr><td colspan="6" class="empty">${bills.length ? t('No matching purchase bills.') : t('No purchase bills yet. Add your first one.')}</td></tr>`}</tbody></table></div></section>`;
  bindSearch();
}
function openPurchaseForm() {
  if (profile.role !== 'owner') return;
  if (planBlocked()) return;
  if (!data.products.length) { toast(t('A purchase bill adds stock to your products.')); return; }
  const suppliers = data.suppliers || [];
  const productOptions = `<option value="">${t('Choose product')}</option>${data.products.map(item => `<option value="${esc(item.id)}">${esc(item.name)} · ${esc(t('{count} in stock', { count: item.stock ?? 0 }))}</option>`).join('')}`;
  const lineItem = `<div class="field sale-section-field"><label>${t('Section')}</label><input name="section" class="sale-section" list="boq-sections" maxlength="80" placeholder="${esc(t('e.g. Foundation'))}"></div><div class="field"><label>${t('Product')}</label><select class="buy-product" required>${productOptions}</select></div><div class="field"><label>${t('Qty')}</label><input class="buy-qty" type="number" min="0.01" step="any" value="1" required></div><div class="field"><label>${t('Rate ₹ (before GST)')}</label><input class="buy-rate" type="number" min="0" step="0.01" required></div><div class="field"><label>${t('GST %')}</label><input class="buy-gst" type="number" min="0" max="100" step="0.01" value="18"></div><button class="row-action remove-line" type="button" aria-label="${esc(t('Remove line'))}">${icons.close}</button>`;
  showModal(t('New purchase bill'), t('Bills from suppliers; stock goes up by itself'), `<div class="form-grid"><div class="field full"><label for="supplierId">${t('Supplier *')}</label><select id="supplierId" name="supplierId" required>${suppliers.length ? `<option value="">${t('Choose supplier')}</option>` : ''}${suppliers.map(item => `<option value="${esc(item.id)}">${esc(item.name)}</option>`).join('')}<option value="__new__" ${suppliers.length ? '' : 'selected'}>${t('+ New supplier')}</option></select></div><div class="field" data-new-supplier><label for="supplierName">${t('Supplier name *')}</label><input id="supplierName" name="supplierName" maxlength="160"></div><div class="field" data-new-supplier><label for="supplierPhone">${t('Phone')}</label><input id="supplierPhone" name="supplierPhone" type="tel" maxlength="18"></div><div class="field" data-new-supplier><label for="supplierGstin">${t('Supplier GSTIN')}</label><input id="supplierGstin" name="supplierGstin" maxlength="15"></div><div class="field" data-new-supplier><label for="supplierState">${t('State')}</label><select id="supplierState" name="supplierState">${stateOptions('')}</select></div><div class="field"><label for="billNumber">${t('Supplier bill number')}</label><input id="billNumber" name="billNumber" maxlength="40"></div><div class="field"><label for="billDate">${t('Bill date')}</label><input id="billDate" name="billDate" type="date" required max="${isoToday()}" value="${isoToday()}"></div><div class="field full"><label>${t('Line items')}</label><div id="line-items"><div class="line-item buy-line">${lineItem}</div></div><button class="button secondary" id="add-line" type="button">${icons.plus} ${t('Add another item')}</button></div><div class="field full"><label class="price-toggle"><input type="checkbox" name="gst" id="gst-check" checked> ${t('GST on this bill')}</label><small>${t('Turn off if the supplier did not charge GST.')}</small></div><div class="field full"><div class="invoice-total" id="buy-total"></div></div></div>`, t('Save and add to stock'), async (values, form) => {
    const items = [...form.querySelectorAll('.buy-line')].map(row => ({ productId: row.querySelector('.buy-product').value, qty: Number(row.querySelector('.buy-qty').value), rate: Number(row.querySelector('.buy-rate').value), gst: Number(row.querySelector('.buy-gst').value) || 0 }));
    if (items.some(item => !item.productId || !(item.qty > 0) || item.rate < 0)) throw new Error(t('Check item quantities and prices'));
    let supplierId = values.get('supplierId');
    if (supplierId === '__new__') {
      const name = String(values.get('supplierName')).trim();
      if (!name) throw new Error(t('Enter the supplier name.'));
      const gstin = String(values.get('supplierGstin')).trim().toUpperCase();
      const supplier = { id: `SUP-${crypto.randomUUID().slice(0, 8).toUpperCase()}`, name, phone: String(values.get('supplierPhone')).trim(), gstin, state: values.get('supplierState') || stateFromGstin(gstin), address: '' };
      await save('suppliers', [supplier]);
      supplierId = supplier.id;
    }
    await createPurchaseBill(supabaseClient, { id: `PB-${crypto.randomUUID().slice(0, 8).toUpperCase()}`, supplierId, billNumber: String(values.get('billNumber')).trim(), date: values.get('billDate'), gst: values.has('gst'), items });
    data = await loadWorkspace(supabaseClient, profile);
    closeModal(); render(); toast(t('Purchase bill saved. Stock updated.'));
  }, true);
  const modal = document.getElementById('modal-root');
  const supplierSelect = modal.querySelector('#supplierId');
  const showSupplier = () => modal.querySelectorAll('[data-new-supplier]').forEach(field => { field.hidden = supplierSelect.value !== '__new__'; });
  supplierSelect.addEventListener('change', showSupplier);
  showSupplier();
  const updateTotal = () => {
    const items = [...modal.querySelectorAll('.buy-line')].map(row => ({ productId: row.querySelector('.buy-product').value, qty: Number(row.querySelector('.buy-qty').value) || 0, rate: Number(row.querySelector('.buy-rate').value) || 0, gst: Number(row.querySelector('.buy-gst').value) || 0 })).filter(item => item.productId);
    const total = purchaseTotals({ gst: modal.querySelector('#gst-check').checked, items });
    modal.querySelector('#buy-total').innerHTML = `<div><span>${t('Taxable value')}</span><strong>${money(total.taxable)}</strong></div><div><span>${t('GST paid')}</span><strong>${money(total.tax)}</strong></div><div class="grand"><span>${t('Total')}</span><strong>${money(total.total)}</strong></div>`;
  };
  // Choosing a product fills in its GST rate and, as a starting rate, its shop price.
  const bindRow = row => {
    row.querySelector('.buy-product').addEventListener('change', event => {
      const item = product(event.target.value);
      row.querySelector('.buy-gst').value = String(item.gst ?? 18);
      if (!row.querySelector('.buy-rate').value && item.shop !== undefined) row.querySelector('.buy-rate').value = String(item.shop);
      updateTotal();
    });
    row.querySelectorAll('input').forEach(input => input.addEventListener('input', updateTotal));
    row.querySelector('.remove-line').addEventListener('click', () => { if (modal.querySelectorAll('.buy-line').length > 1) { row.remove(); updateTotal(); } });
  };
  bindRow(modal.querySelector('.buy-line'));
  modal.querySelector('#gst-check').addEventListener('change', updateTotal);
  modal.querySelector('#add-line').addEventListener('click', () => { const row = document.createElement('div'); row.className = 'line-item buy-line'; row.innerHTML = lineItem; modal.querySelector('#line-items').append(row); bindRow(row); updateTotal(); });
  updateTotal();
}
async function removePurchase(id) {
  if (planBlocked()) return;
  if (!confirm(`${t('Delete this purchase bill?')}\n${t('Its quantities are taken off your stock again.')}`)) return;
  try { await deletePurchaseBill(supabaseClient, id); data = await loadWorkspace(supabaseClient, profile); render(); toast(t('Purchase bill deleted')); }
  catch (error) { toast(errorMessage(error, t('Try again.'))); }
}
// Temporary links to product photos, by storage path ('' when a link could not be made).
const productPhotoUrls = new Map();
function loadProductPhotos(products) {
  const missing = [...new Set(products.map(item => item.image).filter(path => path && !productPhotoUrls.has(path)))];
  if (!missing.length || offlineSince) return;
  missing.forEach(path => productPhotoUrls.set(path, ''));
  productImageUrls(supabaseClient, missing)
    .then(urls => {
      Object.entries(urls).forEach(([path, url]) => productPhotoUrls.set(path, url));
      if (view === 'catalog') renderCatalog();
    })
    .catch(() => { /* photos are optional; the icon stays */ });
}
// The business's own photo, else the shared catalogue photo for its model or type ('' for none).
// Built-in photos of some product types are served from this website.
const typePhotoBase = new URL(import.meta.env.BASE_URL, window.location.href).href;
function productPhotoLink(item) {
  return (item.image && productPhotoUrls.get(item.image)) || catalogPhotoUrl(item, catalogPhotoLinks, typePhotoBase);
}
function productArt(item) {
  const url = productPhotoLink(item);
  return url ? `<img src="${esc(url)}" alt="" loading="lazy">` : productArtSvg(item);
}
// The shared photo library, for platform admins only (the app's operator), so it is not translated.
function renderPhotoLibrary() {
  const words = photoLibraryQuery.toLowerCase().split(/\s+/).filter(Boolean);
  const types = productKinds.map(kind => ({ key: `type:${kind}`, title: productKindLabels[kind] || kind, note: 'Used for every product of this type without a model photo', product: { name: productKindLabels[kind] || kind, category: kind === 'purifier' ? 'Purifiers' : 'Spare parts' } }));
  const models = catalog.map(item => ({ key: item.name, title: item.name, note: `${item.brand} · ${item.category}`, product: item }));
  const all = [...types, ...models].filter(row => words.every(word => `${row.title} ${row.note}`.toLowerCase().includes(word)));
  const shown = all.slice(0, 80);
  const done = models.filter(row => catalogPhotoLinks[row.key]).length;
  const row = item => {
    const link = catalogPhotoLinks[item.key];
    return `<div class="job-row"><div class="product-art ${link ? 'photo' : ''}" style="width:56px;height:56px;flex:none">${link ? `<img src="${esc(link)}" alt="" loading="lazy">` : productArtSvg(item.product)}</div><div class="job-copy"><strong>${esc(item.title)}</strong><span>${esc(item.note)}</span></div><span class="head-actions"><label class="button secondary">${link ? 'Replace' : 'Upload'}<input type="file" accept="image/*" hidden data-photo-key="${esc(item.key)}"></label>${link ? `<button class="button secondary" type="button" data-remove-photo="${esc(item.key)}">Remove</button>` : ''}</span></div>`;
  };
  page.innerHTML = `${pageHead('Shared for every business', 'Catalogue photos', `Photos here show for every business's products that have no photo of their own. ${done} of ${models.length} models have a photo. Use your own photos, or ones the brand lets you use.`, '<button class="button secondary" data-action="close-photo-library">Back to catalogue</button>')}
    <div class="toolbar"><div class="search">${icons.search}<input data-search placeholder="Search models, brands or types…" value="${esc(photoLibraryQuery)}"></div><span class="role-tag">${all.length > shown.length ? `First ${shown.length} of ${all.length}` : `${all.length} shown`}</span></div>
    <section class="panel"><div class="job-list">${shown.map(row).join('') || '<div class="empty">Nothing matches.</div>'}</div></section>`;
  const input = page.querySelector('[data-search]');
  input.addEventListener('input', event => { photoLibraryQuery = event.target.value; renderPhotoLibrary(); const next = page.querySelector('[data-search]'); next.focus(); next.setSelectionRange(photoLibraryQuery.length, photoLibraryQuery.length); });
  page.querySelectorAll('[data-photo-key]').forEach(field => field.addEventListener('change', () => setLibraryPhoto(field)));
  page.querySelectorAll('[data-remove-photo]').forEach(button => button.addEventListener('click', () => removeLibraryPhoto(button)));
}
async function setLibraryPhoto(field) {
  const file = field.files?.[0];
  if (!file) return;
  field.closest('label').classList.add('loading');
  try {
    await uploadCatalogPhoto(supabaseClient, field.dataset.photoKey, await resizePhoto(file));
    catalogPhotoLinks = await loadCatalogPhotos(supabaseClient);
    toast('Photo saved.');
  } catch (error) {
    toast(errorMessage(error, 'The photo could not be saved.'));
  }
  if (view === 'catalog' && photoLibraryOpen) renderPhotoLibrary();
}
async function removeLibraryPhoto(button) {
  if (!window.confirm('Remove this photo for every business?')) return;
  button.disabled = true;
  try {
    await removeCatalogPhoto(supabaseClient, button.dataset.removePhoto);
    catalogPhotoLinks = await loadCatalogPhotos(supabaseClient);
  } catch (error) {
    toast(errorMessage(error, 'The photo could not be removed.'));
  }
  if (view === 'catalog' && photoLibraryOpen) renderPhotoLibrary();
}
// Shrinks a photo to at most 1000 px on its longest side as a JPEG, well under the 1 MB limit.
async function resizePhoto(file) {
  const bitmap = await createImageBitmap(file).catch(() => { throw new Error(t('That photo could not be read. Try another one.')); });
  const scale = Math.min(1, 1000 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve, reject) => canvas.toBlob(blob => (blob ? resolve(blob) : reject(new Error(t('That photo could not be read. Try another one.')))), 'image/jpeg', 0.75));
}
function renderCatalog() {
  if (photoLibraryOpen && platformAdmin) { renderPhotoLibrary(); return; }
  const owner = profile.role === 'owner';
  // Tab values are product categories stored in English (catalogTab); only their labels are translated.
  const used = productCategories.filter(category => data.products.some(item => item.category === category));
  const tabs = [msg('All products'), ...(used.length ? used : ['Purifiers', 'Accessories', 'Spare parts'])];
  if (!tabs.includes(catalogTab)) catalogTab = 'All products';
  const inTab = data.products.filter(item => catalogTab === 'All products' || item.category === catalogTab);
  // Appliance types with products in this tab; a type that has none here falls back to all types.
  const types = groupsIn(inTab);
  if (!types.some(([key]) => key === catalogType)) catalogType = 'all';
  const products = inTab.filter(item => catalogType === 'all' || applianceGroup(item) === catalogType);
  const tier = esc(t(roleView));
  page.innerHTML = `${pageHead(t('Products & pricing'), t('Product catalogue'), t('Products, materials and services · prices shown for {tier} access', { tier }), owner || platformAdmin ? `<div class="head-actions">${platformAdmin ? '<button class="button secondary" data-action="open-photo-library">Catalogue photos</button>' : ''}${owner ? `<button class="button secondary" data-action="import-price-list">${icons.download} ${t('Import price list')}</button><button class="button secondary" data-action="new-product">${icons.plus} ${t('Add product')}</button><button class="button" data-action="add-from-catalogue">${icons.plus} ${t('Add from ready-made list')}</button>` : ''}</div>` : '')}
    <div class="notice">${owner ? t('Previewing {tier} pricing. Each signed-in role can only retrieve its own price tier.', { tier: `<strong>${tier}</strong>` }) : t('Showing the {tier} prices assigned to your account.', { tier: `<strong>${tier}</strong>` })}</div>
    <section class="panel" style="margin-bottom:15px"><div class="tabs">${tabs.map(tab => `<button class="tab ${catalogTab === tab ? 'active' : ''}" data-catalog-tab="${tab}">${t(tab)}</button>`).join('')}</div>${types.length > 1 ? `<div class="tabs type-tabs" aria-label="${esc(t('Type'))}">${[['all', 'All types'], ...types].map(([key, label]) => `<button class="tab ${catalogType === key ? 'active' : ''}" data-catalog-type="${key}">${esc(t(label))}</button>`).join('')}</div>` : ''}</section>
    <div class="product-grid">${products.length ? products.map((item, index) => `<article class="product"><div class="product-top"><div class="product-art ${productPhotoLink(item) ? 'photo' : index % 3 === 1 ? 'blue' : index % 3 === 2 ? 'gold' : ''}">${productArt(item)}</div><span class="category">${esc(t(item.category))}</span></div><div class="product-info"><h3>${esc(item.name)}</h3><p>${esc(item.description)}</p><div class="product-price"><div><span>${t('{tier} price', { tier })}</span><strong>${money(price(item))}</strong></div>${isService(item) ? `<span>${esc(t('Service · per {unit}', { unit: item.unit || 'Nos' }))}</span>` : owner || profile.role === 'technician' ? `<span>${esc(t('{count} in stock', { count: item.stock }))}</span>` : ''}</div>${owner ? `<div class="price-other"><span>${t('Customer')} <b>${money(item.customer)}</b></span><span>${t('Tech')} <b>${money(item.technician)}</b></span><span>${t('Shop')} <b>${money(item.shop)}</b></span></div>` : ''}</div></article>`).join('') : `<div class="empty">${t('No products in this category.')}</div>`}</div>`;
  const credits = photoCredits(products);
  if (credits.length) page.insertAdjacentHTML('beforeend', `<p class="panel-note photo-credits">${t('Photo credits:')} ${credits.map(photo => `<a href="${esc(photo.link)}" target="_blank" rel="noopener">${esc(photo.credit)}</a>`).join(' · ')}</p>`);
  loadProductPhotos(products);
}
function renderAccounts() {
  if (profile.role !== 'owner') { page.innerHTML = `<div class="empty">${t('Only the organization owner can manage accounts.')}</div>`; return; }
  page.innerHTML = `${pageHead(t('People, partners & permissions'), t('Accounts & access'), t('Technician, shop and customer accounts with role-based price access.'), `<div class="head-actions"><button class="button secondary" data-action="business-details">${t('Business details')}</button><button class="button" data-action="new-account">${icons.plus} ${t('Add account')}</button></div>`)}
    <div class="notice"><strong>${t('Access note:')}</strong> ${t('each person signs in with their own email and password, and sees only the records and price tier their role allows.')}</div>
    <section class="panel table-panel"><div class="table-scroll"><table><thead><tr><th>${t('Account')}</th><th>${t('Login ID')}</th><th>${t('Access role')}</th><th>${t('Phone')}</th><th>${t('Business address')}</th><th>${t('GSTIN')}</th><th>${t('Linked record')}</th><th>${t('Price list')}</th><th>${t('Status')}</th><th></th></tr></thead><tbody>${data.accounts.map(account => `<tr><td><div class="person-cell"><span class="mini-avatar">${initials(account.name)}</span><strong>${esc(account.name)}</strong></div></td><td>${esc(account.username)}</td><td><span class="role-tag">${esc(t(account.role))}</span></td><td><a class="call-link" href="tel:${esc(account.phone.replace(/\s/g, ''))}">${esc(account.phone)}</a></td><td>${esc(account.address || '—')}</td><td>${esc(account.gstin || '—')}</td><td>${esc(account.linked)}</td><td>${['Technician', 'Shop', 'Customer'].includes(account.role) ? t(account.role) : t('All prices')}</td><td><span class="status">${esc(t(account.status))}</span></td><td><button class="row-action" data-edit-account="${esc(account.id)}" aria-label="${esc(t('Edit {name}', { name: account.name }))}" title="${esc(t('Edit account'))}">✎</button></td></tr>`).join('')}</tbody></table></div></section>
    <div class="lower-grid"><section class="panel"><div class="panel-head"><div><div class="panel-title">${t('Price access')}</div><div class="panel-note">${t('Each account role sees its own price tier')}</div></div></div><div class="job-list"><div class="job-row"><div class="job-symbol">${icons.person}</div><div class="job-copy"><strong>${t('Customer price')}</strong><span>${t('Retail price shown to end customers')}</span></div><span class="role-tag">${t('Retail')}</span></div><div class="job-row"><div class="job-symbol">${icons.service}</div><div class="job-copy"><strong>${t('Technician price')}</strong><span>${t('Service team rate for spares and units')}</span></div><span class="role-tag">${t('Service')}</span></div><div class="job-row"><div class="job-symbol">${icons.product}</div><div class="job-copy"><strong>${t('Shop price')}</strong><span>${t('Partner / reseller wholesale rate')}</span></div><span class="role-tag">${t('Wholesale')}</span></div></div></section><section class="panel"><div class="panel-head"><div><div class="panel-title">${t('Login details')}</div><div class="panel-note">${t('Account usernames are listed above')}</div></div></div><div class="feed"><div class="feed-line"><span class="feed-dot"></span><div class="feed-text">${t('Passwords are never shown here.')}<span class="feed-time">${t('Invited people choose their own password from the email link, and can reset it from the sign-in screen.')}</span></div></div><div class="feed-line"><span class="feed-dot"></span><div class="feed-text">${t('Technician and shop accounts can be linked to their contact or business records.')}<span class="feed-time">${t('Account records are editable.')}</span></div></div></div></section></div>`;
  page.insertAdjacentHTML('beforeend', renderAuditLog());
}
const auditTableLabels = { customers: msg('Customer'), products: msg('Product'), product_prices: msg('Price'), service_jobs: msg('Service job'), sales_documents: msg('Sales document'), profiles: msg('Team account'), organizations: msg('Business details') };
// One sentence per action, so each language can order the words its own way.
const auditSentences = { insert: msg('{table} {record} added by {person}'), update: msg('{table} {record} changed by {person}'), delete: msg('{table} {record} deleted by {person}') };
function renderAuditLog() {
  const names = new Map(data.accounts.map(account => [account.id, account.name || account.username]));
  const rows = auditLog.map(entry => {
    const values = { table: esc(t(auditTableLabels[entry.table_name] || entry.table_name)), record: `<strong>${esc(entry.record_id)}</strong>`, person: esc(names.get(entry.changed_by) || (entry.changed_by ? t('a removed account') : t('the system'))), action: esc(entry.action) };
    const sentence = auditSentences[entry.action] ? t(auditSentences[entry.action], values) : t('{table} {record} {action} by {person}', values);
    return `<div class="feed-line"><span class="feed-dot"></span><div class="feed-text">${sentence}<span class="feed-time">${esc(new Date(entry.changed_at).toLocaleString(dateLocale, { dateStyle: 'medium', timeStyle: 'short' }))}</span></div></div>`;
  }).join('');
  return `<section class="panel" style="margin-top:16px"><div class="panel-head"><div><div class="panel-title">${t('Activity log')}</div><div class="panel-note">${t('Last 50 changes to customers, products, prices, jobs, invoices and team accounts')}</div></div></div><div class="feed">${rows || `<div class="empty">${t('No changes recorded yet.')}</div>`}</div></section>`;
}
function renderFeedback() {
  const owner = profile.role === 'owner';
  const entries = [...data.feedback].filter(item => `${item.id} ${item.type} ${item.title} ${item.description} ${item.name} ${item.phone}`.toLowerCase().includes(searchQuery.toLowerCase())).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const statuses = ['New', 'In review', 'In progress', 'Planned', 'Resolved', 'Closed'];
  page.innerHTML = `${pageHead(t('Customer support'), t('Feedback & issues'), t('Customer feedback, reported problems, and product ideas.'), `<button class="button" data-action="submit-feedback">${icons.plus} ${t('Submit feedback')}</button>`)}
    <div class="notice"><strong>${t('Support:')}</strong> ${t('reports are linked to your signed-in account and visible according to your organization role.')}</div>
    <div class="toolbar"><div class="search">${icons.search}<input data-search placeholder="${esc(t('Search reports, customers or reference…'))}" value="${esc(searchQuery)}"></div><span class="role-tag">${esc(t('{count} submitted', { count: data.feedback.length }))}</span></div>
    <section class="panel table-panel"><div class="table-scroll"><table><thead><tr><th>${t('Report')}</th><th>${t('Category')}</th><th>${t('Customer')}</th><th>${t('Priority')}</th><th>${t('Submitted')}</th><th>${t('Status')}</th></tr></thead><tbody>${entries.length ? entries.map(item => `<tr><td><strong>${esc(item.title)}</strong><div class="muted-cell">${esc(item.id)} · ${esc(item.description)}</div>${item.reference ? `<div class="muted-cell">${esc(t('Ref: {reference}', { reference: item.reference }))}</div>` : ''}</td><td><span class="role-tag">${esc(t(item.type))}</span></td><td><strong>${esc(item.name)}</strong><div class="muted-cell">${esc(item.phone)}${item.email ? ` · ${esc(item.email)}` : ''}</div></td><td><span class="status ${item.priority.toLowerCase()}">${esc(t(item.priority))}</span></td><td>${date(item.date)}</td><td>${owner ? `<select class="filter-select" data-feedback-status="${esc(item.id)}" aria-label="${esc(t('Update status for {id}', { id: item.title }))}">${statuses.map(status => `<option value="${status}" ${item.status === status ? 'selected' : ''}>${t(status)}</option>`).join('')}</select>` : `<span class="status ${item.status.toLowerCase().replace(/\s+/g, '-')}">${esc(t(item.status))}</span>`}</td></tr>`).join('') : `<tr><td colspan="6" class="empty">${t('No feedback reports yet.')}</td></tr>`}</tbody></table></div></section>`;
  bindSearch();
}
function bindSearch() {
  const input = page.querySelector('[data-search]');
  input.addEventListener('input', event => { searchQuery = event.target.value; render(); const next = page.querySelector('[data-search]'); next.focus(); next.setSelectionRange(searchQuery.length, searchQuery.length); });
}
// Supabase returns database errors as plain objects, not Error instances, so read the message
// from whatever was thrown.
function errorMessage(error, fallback) {
  return typeof error?.message === 'string' && error.message ? error.message : fallback;
}
function toast(message) {
  const root = document.getElementById('toast-root');
  root.innerHTML = `<div class="toast">${esc(message)}</div>`;
  window.setTimeout(() => { root.innerHTML = ''; }, 2600);
}
function showModal(title, subtitle, body, submitLabel, onSubmit, wide = false) {
  const root = document.getElementById('modal-root');
  root.innerHTML = `<div class="overlay" data-dismiss><section class="modal ${wide ? 'wide' : ''}" role="dialog" aria-modal="true" aria-label="${esc(title)}"><div class="modal-head"><div><h2>${esc(title)}</h2><p>${esc(subtitle)}</p></div><button class="icon-button" data-close aria-label="${esc(t('Close'))}">${icons.close}</button></div><div class="modal-body"><form id="active-form">${body}<div class="modal-actions"><button type="button" class="button secondary" data-close>${t('Cancel')}</button><button type="submit" class="button">${esc(submitLabel)}</button></div></form></div></section></div>`;
  root.querySelectorAll('[data-close]').forEach(button => button.addEventListener('click', closeModal));
  root.querySelector('[data-dismiss]').addEventListener('click', event => { if (event.target === event.currentTarget) closeModal(); });
  root.querySelector('#active-form').addEventListener('submit', async event => {
    event.preventDefault();
    if (offlineSince && onSubmit !== closeModal) { toast(t('You are offline. Changes can be saved once you are back online.')); return; }
    const submit = event.currentTarget.querySelector('[type="submit"]');
    submit.disabled = true;
    try { await onSubmit(new FormData(event.currentTarget), event.currentTarget); }
    catch (error) { submit.disabled = false; toast(errorMessage(error, t('Save failed. Try again.'))); }
  });
}
function closeModal() { document.getElementById('modal-root').innerHTML = ''; }
function customerOptions(selected = '') { return data.customers.map(item => `<option value="${esc(item.id)}" ${item.id === selected ? 'selected' : ''}>${esc(item.name)} · ${esc(item.phone)}</option>`).join(''); }
function openCustomerForm(existing) {
  if (profile.role !== 'owner') { toast(t('Only the owner can manage customer records')); return; }
  if (planBlocked()) return;
  const item = existing || {};
  const customerTypes = [msg('Residential'), msg('Commercial'), msg('Apartment')];
  showModal(existing ? t('Edit customer') : t('Add customer'), t('Contact, address and installation details'), `<div class="form-grid"><div class="field"><label for="name">${t('Customer / business name *')}</label><input id="name" name="name" required value="${esc(item.name || '')}"></div><div class="field"><label for="phone">${t('Phone number *')}</label><div class="phone-row"><input name="country_code" aria-label="${t('Country code')}" inputmode="tel" maxlength="5" value="${esc(splitPhone(item.phone).code)}"><input id="phone" name="phone" type="tel" required inputmode="tel" maxlength="18" placeholder="98480 12345" value="${esc(splitPhone(item.phone).number)}"></div></div><div class="field"><label for="email">${t('Email')}</label><input id="email" name="email" type="email" value="${esc(item.email || '')}"></div><div class="field"><label for="type">${t('Customer type')}</label><select id="type" name="type">${customerTypes.map(type => `<option value="${type}" ${item.type === type ? 'selected' : ''}>${t(type)}</option>`).join('')}</select></div><div class="field full"><label for="address">${t('Full address')}</label><textarea id="address" name="address">${esc(item.address || '')}</textarea></div><div class="field"><label for="gstin">${t('Customer GSTIN (business customers)')}</label><input id="gstin" name="gstin" maxlength="15" value="${esc(item.gstin || '')}"></div><div class="field"><label for="state">${t('State (place of supply)')}</label><select id="state" name="state">${stateOptions(item.state || '')}</select></div><div class="field"><label for="purifier">${t('Product, model or site')}</label><input id="purifier" name="purifier" value="${esc(item.purifier || '')}"></div><div class="field"><label for="installed">${t('Installation date')}</label><input id="installed" name="installed" type="date" value="${esc(item.installed || '')}"></div><div class="field"><label for="serviceEvery">${t('Regular service')}</label><select id="serviceEvery" name="serviceEvery">${['', '1', '2', '3', '4', '6', '12'].map(value => `<option value="${value}" ${String(item.serviceEvery || '') === value ? 'selected' : ''}>${value ? (value === '1' ? t('Every month') : esc(t('Every {count} months', { count: value }))) : t('No regular service')}</option>`).join('')}</select></div><div class="field"><label for="nextService">${t('Next service date')}</label><input id="nextService" name="nextService" type="date" value="${esc(item.nextService || '')}"><small>${t('Filled in from the installation date if left empty.')}</small></div></div>`, existing ? t('Save changes') : t('Add customer'), async form => {
    const { country_code: code, ...value } = Object.fromEntries(form.entries());
    value.phone = validPhone(joinPhone(code, value.phone));
    if (!value.phone) throw new Error(t('Enter a valid mobile number and country code.'));
    value.serviceEvery = Number(value.serviceEvery) || null;
    if (!value.serviceEvery) value.nextService = '';
    else if (!value.nextService) value.nextService = firstServiceDate(value.installed, value.serviceEvery, isoToday());
    const next = { ...item, ...value, id: existing?.id || `C-${crypto.randomUUID().slice(0, 8).toUpperCase()}`, notes: item.notes || '', gstin: value.gstin.trim().toUpperCase(), state: value.state || stateFromGstin(value.gstin) };
    await save('customers', [next]);
    if (existing) Object.assign(existing, next); else data.customers.unshift(next);
    closeModal(); render(); toast(existing ? t('Customer updated') : t('Customer added'));
  });
}
function openJobForm(existing, preset = {}) {
  if (!data.customers.length) { toast(t('Add a customer before scheduling a service job')); return; }
  if (profile.role !== 'owner' && (profile.role !== 'technician' || !existing)) { toast(t('Only an owner can schedule a service job')); return; }
  if (planBlocked()) return;
  const item = existing || preset;
  const technicianMode = profile.role === 'technician';
  // Option values stay in English (they are stored); only the labels are translated.
  const option = (value, selected) => `<option value="${value}" ${selected ? 'selected' : ''}>${t(value)}</option>`;
  const jobTypes = [msg('Site visit / measurement'), msg('Installation'), msg('Uninstallation'), msg('Repair'), msg('Service / cleaning'), msg('Gas refill'), msg('Filter replacement'), msg('Painting work'), msg('Electrical work'), msg('Plumbing work'), msg('Carpentry / interior work'), msg('Civil / construction work'), msg('Fabrication work'), msg('Routine maintenance'), msg('Quarterly maintenance'), msg('Low water flow'), msg('Other')];
  const jobStatuses = [msg('Scheduled'), msg('In progress'), msg('Completed'), msg('Cancelled')];
  const formBody = technicianMode
    ? `<div class="form-grid"><div class="field"><label>${t('Customer')}</label><input value="${esc(customer(item.customerId).name)}" disabled></div><div class="field"><label>${t('Service type')}</label><input value="${esc(t(item.type))}" disabled></div><div class="field full"><label for="status">${t('Update status')}</label><select name="status" id="status">${option('In progress', item.status === 'In progress')}${option('Completed', item.status === 'Completed')}</select></div><div class="field full"><label for="notes">${t('Service notes')}</label><textarea id="notes" name="notes">${esc(item.notes || '')}</textarea></div></div>`
    : `<div class="form-grid"><div class="field full"><label for="customerId">${t('Customer *')}</label><select id="customerId" name="customerId" required>${customerOptions(item.customerId)}</select></div><div class="field"><label for="type">${t('Service type *')}</label><select id="type" name="type" required>${jobTypesFor(jobTypes, organization?.business_types).map(type => option(type, item.type === type)).join('')}</select></div><div class="field"><label for="date">${t('Visit date *')}</label><input id="date" name="date" type="date" required value="${esc(item.date || new Date().toISOString().slice(0, 10))}"></div><div class="field"><label for="technician">${t('Technician')}</label><input id="technician" name="technician" list="technician-list" value="${esc(item.technician || '')}"><datalist id="technician-list">${data.accounts.filter(account => account.role === 'Technician').map(account => `<option value="${esc(account.name)}"></option>`).join('')}</datalist></div><div class="field"><label for="status">${t('Status')}</label><select name="status" id="status">${jobStatuses.map(status => option(status, item.status === status)).join('')}</select></div><div class="field full"><label for="notes">${t('Job notes')}</label><textarea id="notes" name="notes">${esc(item.notes || '')}</textarea></div></div>`;
  showModal(technicianMode ? t('Update service job') : existing ? t('Edit service job') : t('Schedule service'), t('Installation, maintenance and repair visits'), formBody, technicianMode ? t('Save update') : existing ? t('Save changes') : t('Schedule job'), async form => {
    const value = Object.fromEntries(form.entries());
    if (technicianMode) {
      const { error } = await supabaseClient.rpc('set_service_job_status', { job_id: existing.id, next_status: value.status, job_notes: value.notes || null });
      if (error) throw error;
      Object.assign(existing, { status: value.status, notes: value.notes });
    } else {
      const next = { ...item, ...value, id: existing?.id || `SR-${crypto.randomUUID().slice(0, 8).toUpperCase()}` };
      await save('jobs', [next]);
      if (existing) Object.assign(existing, next); else data.jobs.unshift(next);
    }
    closeModal(); render(); toast(technicianMode ? t('Service update saved') : existing ? t('Service job updated') : t('Service job scheduled'));
  });
}
function openAccountForm(existing) {
  if (profile.role !== 'owner') { toast(t('Only the organization owner can manage accounts')); return; }
  const item = existing || {};
  const roles = existing ? [msg('Technician'), msg('Shop'), msg('Customer'), msg('Owner')] : [msg('Technician'), msg('Shop'), msg('Customer')];
  showModal(existing ? t('Edit account') : t('Invite account'), t('Supabase sends a secure sign-in invitation to the email address.'), `<div class="form-grid"><div class="field"><label for="name">${t('Name / business *')}</label><input id="name" name="name" required value="${esc(item.name || '')}"></div><div class="field"><label for="username">${t('Login email *')}</label><input id="username" name="username" type="email" required value="${esc(item.username || '')}" ${existing ? 'readonly' : ''}></div><div class="field"><label for="role">${t('Access role')}</label><select id="role" name="role">${roles.map(role => `<option value="${role}" ${item.role === role ? 'selected' : ''}>${t(role)}</option>`).join('')}</select></div><div class="field"><label for="phone">${t('Phone number')}</label><input id="phone" name="phone" type="tel" value="${esc(item.phone || '')}"></div><div class="field full"><label for="address">${t('Shop / business address')}</label><input id="address" name="address" value="${esc(item.address || '')}"></div><div class="field"><label for="gstin">${t('GSTIN')}</label><input id="gstin" name="gstin" maxlength="15" value="${esc(item.gstin || '')}"></div><div class="field"><label for="linked">${t('Linked customer record ID')}</label><select id="linked" name="linked"><option value="">${t('Not linked')}</option>${data.customers.map(customerItem => `<option value="${esc(customerItem.id)}" ${item.linked === customerItem.id ? 'selected' : ''}>${esc(customerItem.name)} · ${esc(customerItem.id)}</option>`).join('')}</select></div><div class="field"><label for="status">${t('Account status')}</label><select id="status" name="status"><option value="Active" ${item.status !== 'Inactive' ? 'selected' : ''}>${t('Active')}</option><option value="Inactive" ${item.status === 'Inactive' ? 'selected' : ''}>${t('Inactive')}</option></select></div></div><p style="margin:13px 0 0;color:#63776c;font-size:11px">${t('Users set their own password through Supabase’s email invitation. Passwords are never stored here.')}</p>`, existing ? t('Save changes') : t('Send invitation'), async form => {
    const value = Object.fromEntries(form.entries());
    if (existing) {
      const { error } = await supabaseClient.from('profiles').update({
        full_name: value.name.trim(),
        phone: value.phone.trim(),
        role: value.role.toLowerCase(),
        business_name: value.role === 'Shop' ? value.name.trim() : '',
        business_address: value.address.trim(),
        gstin: value.gstin.trim(),
        customer_id: value.role === 'Customer' ? value.linked || null : null,
        active: value.status === 'Active'
      }).eq('user_id', existing.id).eq('organization_id', profile.organization_id);
      if (error) throw error;
    } else {
      await inviteMember(supabaseClient, { ...value, email: value.username });
    }
    data = await loadWorkspace(supabaseClient, profile);
    closeModal(); render(); toast(existing ? t('Account updated') : t('Invitation sent'));
  });
}
function openFeedbackForm() {
  const option = value => `<option value="${value}">${t(value)}</option>`;
  showModal(t('Submit feedback'), t('Tell us about your experience or something that needs attention'), `<div class="form-grid"><div class="field"><label for="type">${t('What would you like to share? *')}</label><select id="type" name="type" required>${[msg('Customer feedback'), msg('Issue'), msg('Bug'), msg('Feature request')].map(option).join('')}</select></div><div class="field"><label for="priority">${t('Priority')}</label><select id="priority" name="priority">${[msg('Normal'), msg('High'), msg('Urgent')].map(option).join('')}</select></div><div class="field"><label for="name">${t('Your name')}</label><input id="name" name="name" value="${esc(profile.full_name)}" readonly></div><div class="field"><label for="phone">${t('Phone number')}</label><input id="phone" name="phone" value="${esc(profile.phone)}" readonly></div><div class="field"><label for="email">${t('Account email')}</label><input id="email" name="email" value="${esc(profile.login_email)}" readonly></div><div class="field"><label for="reference">${t('Product, job or invoice reference')}</label><input id="reference" name="reference" placeholder="${esc(t('Optional'))}"></div><div class="field full"><label for="title">${t('Subject *')}</label><input id="title" name="title" required maxlength="100"></div><div class="field full"><label for="description">${t('Details *')}</label><textarea id="description" name="description" required maxlength="2000"></textarea></div></div>`, t('Send feedback'), async form => {
    const values = Object.fromEntries(form.entries());
    const entry = { ...values, customerId: profile.customer_id || '', id: `FB-${crypto.randomUUID().slice(0, 8).toUpperCase()}`, date: new Date().toISOString().slice(0, 10), createdAt: new Date().toISOString(), status: 'New' };
    await save('feedback', [entry]);
    data.feedback.unshift(entry);
    closeModal(); render(); toast(t('Feedback submitted'));
  }, true);
}
// Suggestions and problems about the app go to the TiruFix team, from any page.
function openAppFeedbackForm() {
  if (!supabaseClient || !profile) return;
  const kinds = [msg('Suggestion'), msg('Problem')];
  const inbox = platformAdmin ? '<p><button class="button secondary" type="button" data-action="open-app-feedback">See all app feedback</button></p>' : '';
  showModal(t('Send feedback to TiruFix'), t('Ideas to improve the app, or something that is not working'), `<div class="form-grid"><div class="field full"><label for="kind">${t('What would you like to share? *')}</label><select id="kind" name="kind">${kinds.map(kind => `<option value="${kind}">${t(kind)}</option>`).join('')}</select></div><div class="field full"><label for="message">${t('Your message *')}</label><textarea id="message" name="message" required maxlength="2000"></textarea></div></div><p class="panel-note">${t('This goes to the TiruFix app team.')}</p>${inbox}`, t('Send feedback'), async form => {
    await sendAppFeedback(supabaseClient, { kind: form.get('kind'), page: view, message: String(form.get('message')), platform: 'web', appVersion });
    closeModal(); toast(t('Thank you! Your feedback was sent.'));
  });
}
// Every business's app feedback, for platform admins (the app's operator), so it is not translated.
function renderAppFeedback() {
  if (appFeedbackRows === null) {
    page.innerHTML = `${pageHead('TiruFix', 'App feedback', 'Loading…')}`;
    loadAppFeedback(supabaseClient)
      .then(rows => { appFeedbackRows = rows; if (appFeedbackOpen) render(); })
      .catch(error => { appFeedbackRows = []; toast(errorMessage(error, 'Could not load app feedback')); if (appFeedbackOpen) render(); });
    return;
  }
  const when = value => new Date(value).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' });
  page.innerHTML = `${pageHead('TiruFix', 'App feedback', `${appFeedbackRows.length} from every business, newest first`, '<button class="button secondary" data-action="close-app-feedback">Back</button>')}
    <section class="panel table-panel"><div class="table-scroll"><table><thead><tr><th>Sent</th><th>Type</th><th>Message</th><th>From</th><th>Where</th><th></th></tr></thead><tbody>${appFeedbackRows.length ? appFeedbackRows.map(item => `<tr><td>${esc(when(item.created_at))}</td><td><span class="status ${item.kind === 'Problem' ? 'urgent' : 'normal'}">${esc(item.kind)}</span></td><td><div class="app-feedback-message">${esc(item.message)}</div></td><td><strong>${esc(item.name || '—')}</strong><div class="muted-cell">${esc(item.business)} · ${esc(item.role)}</div><div class="muted-cell">${esc(item.phone)}${item.email ? ` · ${esc(item.email)}` : ''}</div></td><td>${esc(item.page)}<div class="muted-cell">${esc(item.platform)} ${esc(item.app_version)}</div></td><td><button class="button secondary" type="button" data-remove-app-feedback="${esc(item.id)}">Remove</button></td></tr>`).join('') : '<tr><td colspan="6" class="empty">No app feedback yet.</td></tr>'}</tbody></table></div></section>`;
}
async function deleteAppFeedback(id) {
  if (!window.confirm('Remove this feedback?')) return;
  try {
    await removeAppFeedback(supabaseClient, id);
    appFeedbackRows = appFeedbackRows.filter(item => item.id !== id);
    render();
  } catch (error) { toast(errorMessage(error, 'Could not remove it')); }
}
function openMoreMenu() {
  const tools = [
    ['catalog', t('Product catalogue'), icons.product],
    ['amc', t('AMC contracts'), icons.calendar],
    ...(isWaterBusiness() ? [['deliveries', t('Deliveries'), icons.calendar]] : []),
    ...(isLabourBusiness() ? [['projects', t('Projects'), icons.calendar], ['labour', t('Labour'), icons.person]] : []),
    ...(isStaysBusiness() ? [['stays', t('Rooms'), icons.calendar]] : []),
    ...(isTravelBusiness() ? [['travel', t('Trips'), icons.calendar]] : []),
    ['purchases', t('Purchases'), icons.download],
    ['accounts', t('Accounts & access'), icons.person],
    ['feedback', t('Feedback & issues'), icons.service]
  ].filter(([target]) => ({ owner: ['catalog', 'deliveries', 'projects', 'labour', 'stays', 'travel', 'amc', 'purchases', 'accounts', 'feedback'], technician: ['catalog', 'feedback'], shop: ['catalog', 'feedback'], customer: ['catalog', 'feedback'] }[profile.role] || []).includes(target));
  const body = `<div class="quick-grid">${tools.map(([target, label, icon]) => `<button class="quick-action" type="button" data-nav="${target}">${icon}<span>${label}</span></button>`).join('')}${profile.role === 'owner' ? `<button class="quick-action" type="button" data-action="business-report">${icons.invoice}<span>${t('Business report')}</span></button>` : ''}<button class="quick-action" type="button" data-action="my-account">${icons.person}<span>${t('My account')}</span></button></div>`;
  showModal(t('More tools'), t('Products, team access, and customer feedback'), body, t('Done'), closeModal);
}
// The owner's month at a glance (the same report as in the app): sales, collections, GST, service
// work and the best products and customers.
function openBusinessReport(month) {
  const now = new Date();
  const months = Array.from({ length: 6 }, (_, index) => {
    const date = new Date(now.getFullYear(), now.getMonth() - index, 1);
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
  });
  const chosen = months.includes(month) ? month : months[0];
  const report = monthReport(data, chosen);
  const gstFiles = gstr1(data.documents, chosen, documentDetails);
  const previous = monthReport(data, months[months.indexOf(chosen) + 1] || '');
  const change = previous.sales ? Math.round((report.sales - previous.sales) / previous.sales * 100) : null;
  const label = value => new Intl.DateTimeFormat(getLanguage(), { month: 'long', year: 'numeric' }).format(new Date(`${value}-01T00:00:00`));
  const tile = (title, value, note) => `<div class="report-tile"><span>${esc(title)}</span><strong>${value}</strong><small>${esc(note)}</small></div>`;
  const list = (rows, empty) => rows.length ? `<ol class="report-list">${rows.join('')}</ol>` : `<p class="panel-note">${esc(empty)}</p>`;
  const body = `<div class="field"><label for="report-month">${t('Month')}</label><select id="report-month">${months.map(value => `<option value="${value}" ${value === chosen ? 'selected' : ''}>${esc(label(value))}</option>`).join('')}</select></div>
    <div class="report-tiles">${tile(t('Sales'), money(report.sales), change === null ? t('{count} invoices', { count: report.invoices }) : t('{change}% vs last month · {count} invoices', { change: change > 0 ? `+${change}` : String(change), count: report.invoices }))}${tile(t('Collected'), money(report.collected), t('{amount} still pending', { amount: money(report.pending) }))}${tile(t('GST collected'), money(report.tax), report.returns ? t('After {amount} of returns ({count} credit notes)', { amount: money(report.returns), count: report.creditNotes }) : t('On this month’s invoices'))}${tile(t('Service jobs done'), report.jobsDone, t('{count} still open', { count: report.jobsOpen }))}</div>
    <div class="report-columns"><section><h3>${t('Top products')}</h3>${list(report.topProducts.map(item => `<li><span>${esc(item.name)}<small>${esc(t('{count} sold', { count: item.qty }))}</small></span><strong>${money(item.amount)}</strong></li>`), t('No invoices this month.'))}</section><section><h3>${t('Top customers')}</h3>${list(report.topCustomers.map(item => `<li><span>${esc(item.name || t('Customer'))}</span><strong>${money(item.amount)}</strong></li>`), t('No invoices this month.'))}</section></div>
    <div class="report-columns"><section><h3>${t('Purchases')}</h3><ol class="report-list plain"><li><span>${t('Bought (with GST)')}</span><strong>${money(report.purchased)}</strong></li><li><span>${t('GST paid on purchases')}</span><strong>${money(report.inputTax)}</strong></li><li><span>${t('GST to pay (collected − paid)')}</span><strong>${money(Math.max(0, report.tax - report.inputTax))}</strong></li></ol><p class="panel-note">${esc(t('{count} bills from suppliers', { count: report.purchases }))}</p></section>
    <section><h3>${t('GSTR-1 for your accountant')}</h3><p class="panel-note">${esc(t('CSV files in the GST offline tool format: B2B, B2C small, HSN summary and credit notes to businesses (CDNR).'))}</p><div class="gstr1-buttons">${gstFiles.files.map((file, index) => `<button class="button secondary small-button" type="button" data-gstr1="${index}">${esc(t('Download {file} ({count} rows)', { file: file.name, count: file.rows }))}</button>`).join('')}</div></section></div>
    <p class="panel-note">${esc(t('{count} quotations made this month. Cancelled invoices are not counted.', { count: report.quotations }))}</p>`;
  showModal(t('Business report'), t('Sales, collections and best sellers by month'), body, t('Done'), closeModal, true);
  document.getElementById('report-month').addEventListener('change', event => openBusinessReport(event.target.value));
  document.querySelectorAll('[data-gstr1]').forEach(button => button.addEventListener('click', () => downloadText(gstFiles.files[Number(button.dataset.gstr1)])));
}
// The owner's types of business: asked once on the overview, changed in Business details. They
// decide which ready-made products, job types and sample data the business sees first.
function businessTypeChecks(selected = []) {
  return `<div class="trade-checks">${trades.map(([key, label]) => `<label class="trade-check"><input type="checkbox" name="trade" value="${key}" ${selected.includes(key) ? 'checked' : ''}> <span>${esc(t(label))}</span></label>`).join('')}</div>`;
}
function businessTypesPanel() {
  if (organization?.business_types?.length) return '';
  return `<section class="setup-panel business-types"><div class="setup-copy"><div class="eyebrow">${t('Set up your app')}</div><h2>${t('What type of business do you have?')}</h2><p class="panel-note">${esc(t('Choose all that apply. TiruFix then shows you the right ready-made products and job types.'))}</p>${businessTypeChecks()}</div><div class="setup-actions"><button class="button" type="button" data-action="save-business-types">${t('Save')}</button></div></section>`;
}
async function saveBusinessTypes(button) {
  const types = [...document.querySelectorAll('.business-types input[name="trade"]:checked')].map(input => input.value);
  if (!types.length) { toast(t('Choose at least one type of business.')); return; }
  if (planBlocked()) return;
  button.disabled = true;
  try { organization = await setBusinessTypes(supabaseClient, profile.organization_id, types); render(); toast(t('Saved. Add your products from the ready-made list.')); }
  catch (error) { button.disabled = false; toast(errorMessage(error, t('Save failed. Try again.'))); }
}
// Add many ready-made products at once: tick the ones the business sells, then give each a price.
function openCatalogPicker(types = organization?.business_types || []) {
  if (profile.role !== 'owner') return;
  if (planBlocked()) return;
  const have = new Set(data.products.map(item => item.name.trim().toLowerCase()));
  const items = catalogFor(types);
  const groups = new Map();
  items.forEach((item, index) => {
    const key = applianceGroup(item);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push({ item, index });
  });
  const groupName = key => applianceGroups.find(([value]) => value === key)?.[1] || 'Other';
  const lists = [...groups.entries()].map(([key, entries]) => `<details class="pick-group" ${groups.size <= 3 ? 'open' : ''}><summary><span>${esc(t(groupName(key)))}</span><small>${esc(t('{count} items', { count: entries.length }))}</small><button type="button" class="link-button" data-pick-all="${key}">${t('Select all')}</button></summary><div class="pick-list" data-group="${key}">${entries.map(({ item, index }) => {
    const added = have.has(item.name.toLowerCase());
    return `<label class="pick-item ${added ? 'added' : ''}" data-name="${esc(item.name.toLowerCase())}"><input type="checkbox" value="${index}" ${added ? 'disabled' : ''}> <span>${esc(item.name)}</span><small>${added ? t('Added') : `${esc(item.unit)} · GST ${item.gst}%`}</small></label>`;
  }).join('')}</div></details>`).join('');
  showModal(t('Add from ready-made list'), t('Tick the products and services you sell. You set the prices next.'), `<div class="field full"><label>${t('Type of business')}</label>${businessTypeChecks(types)}</div><div class="toolbar pick-search"><div class="search">${icons.search}<input id="pick-search" placeholder="${esc(t('Search, e.g. emulsion, MCB, plywood'))}"></div><span class="role-tag" id="pick-count">${esc(t('{count} selected', { count: 0 }))}</span></div><div class="pick-groups">${lists || `<p class="empty">${t('No ready-made items for these types.')}</p>`}</div>`, t('Next: set prices'), async (values, form) => {
    const chosen = [...form.querySelectorAll('.pick-list input:checked')].map(input => items[Number(input.value)]);
    if (!chosen.length) throw new Error(t('Tick at least one product.'));
    openPriceStep(chosen);
  }, true);
  const modal = document.getElementById('modal-root');
  const count = () => { modal.querySelector('#pick-count').textContent = t('{count} selected', { count: modal.querySelectorAll('.pick-list input:checked').length }); };
  modal.querySelectorAll('.pick-list input').forEach(input => input.addEventListener('change', count));
  modal.querySelectorAll('[data-pick-all]').forEach(button => button.addEventListener('click', event => {
    event.preventDefault();
    const boxes = [...modal.querySelectorAll(`.pick-list[data-group="${button.dataset.pickAll}"] input:not(:disabled)`)].filter(input => !input.closest('.pick-item').hidden);
    const all = boxes.every(input => input.checked);
    boxes.forEach(input => { input.checked = !all; });
    count();
  }));
  // Changing the types shows their items (what is ticked so far is kept only within the same types).
  modal.querySelectorAll('.trade-check input').forEach(input => input.addEventListener('change', () => {
    openCatalogPicker([...modal.querySelectorAll('.trade-check input:checked')].map(box => box.value));
  }));
  modal.querySelector('#pick-search').addEventListener('input', event => {
    const words = event.target.value.toLowerCase().split(/\s+/).filter(Boolean);
    modal.querySelectorAll('.pick-item').forEach(row => { row.hidden = !words.every(word => row.dataset.name.includes(word)); });
    modal.querySelectorAll('.pick-group').forEach(group => {
      const shown = [...group.querySelectorAll('.pick-item')].some(row => !row.hidden);
      group.hidden = !shown;
      if (words.length && shown) group.open = true;
    });
  });
}
function openPriceStep(chosen) {
  const rows = chosen.map((item, index) => `<tr><td><strong>${esc(item.name)}</strong><div class="muted-cell">${esc(t(item.category))} · ${esc(item.hsn)} · GST ${item.gst}%</div></td><td><input class="price-input" name="price-${index}" type="number" min="0.01" step="any" inputmode="decimal" placeholder="${esc(t('₹ per {unit}', { unit: item.unit }))}" aria-label="${esc(t('Price of {name}', { name: item.name }))}"></td><td>${isService(item) ? `<span class="muted-cell">${t('Service')}</span>` : `<input class="price-input" name="stock-${index}" type="number" min="0" step="any" value="0" aria-label="${esc(t('Stock of {name}', { name: item.name }))}">`}</td></tr>`).join('');
  showModal(t('Set prices'), t('Your selling price to customers. Items left without a price are not added.'), `<div class="table-scroll"><table class="price-table"><thead><tr><th>${t('Product')}</th><th>${t('Price (₹)')}</th><th>${t('Stock')}</th></tr></thead><tbody>${rows}</tbody></table></div><p class="panel-note">${esc(t('Technician and shop prices start the same; change them any time in the catalogue.'))}</p>`, t('Add products'), async values => {
    const products = chosen.map((item, index) => {
      const price = Number(values.get(`price-${index}`));
      if (!(price > 0)) return null;
      return { id: `P-${crypto.randomUUID().slice(0, 8).toUpperCase()}`, name: item.name, category: item.category, description: '', hsn: item.hsn, unit: item.unit, gst: item.gst, image: '', stock: isService(item) ? 0 : Math.max(0, Number(values.get(`stock-${index}`)) || 0), customer: price, technician: price, shop: price };
    }).filter(Boolean);
    if (!products.length) throw new Error(t('Enter a price for at least one product.'));
    for (let start = 0; start < products.length; start += 100) await save('products', products.slice(start, start + 100));
    data = await loadWorkspace(supabaseClient, profile);
    closeModal(); render();
    const skipped = chosen.length - products.length;
    toast(skipped ? t('{count} products added. {skipped} without a price were left out.', { count: products.length, skipped }) : t('{count} products added', { count: products.length }));
  }, true);
}
// Water can deliveries (packaged drinking water businesses): the day's cans and empties per
// customer, each customer's monthly bill, and the jars and deposits each one holds. Owner only.
const deliveryTabs = [msg('Day'), msg('Monthly bills'), msg('Jars & deposits')];
const isWaterBusiness = () => (organization?.business_types || []).includes('water');
// The can most deliveries are of: a 20 L can if there is one, else the first product.
function defaultCan() {
  return data.products.find(item => /20\s*l/i.test(item.name) && !isService(item)) || data.products.find(item => !isService(item)) || data.products[0];
}
function renderDeliveries() {
  const list = data.deliveries || [];
  const tabs = `<div class="tabs">${deliveryTabs.map(tab => `<button class="tab ${deliveryTab === tab ? 'active' : ''}" data-delivery-tab="${tab}">${t(tab)}</button>`).join('')}</div>`;
  const head = pageHead(t('Water cans'), t('Deliveries'), t('Cans delivered and empties collected each day, billed once a month.'), '');
  if (!data.products.length) { page.innerHTML = `${head}<div class="notice">${t('Add your 20 L can as a product first, from the ready-made list.')} <button class="button secondary" data-action="add-from-catalogue">${t('Add from ready-made list')}</button></div>`; return; }
  if (deliveryTab === 'Monthly bills') {
    const now = new Date();
    const months = Array.from({ length: 6 }, (_, index) => { const date = new Date(now.getFullYear(), now.getMonth() - index, 1); return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`; });
    if (!months.includes(deliveryMonth)) deliveryMonth = months[0];
    const label = value => new Intl.DateTimeFormat(getLanguage(), { month: 'long', year: 'numeric' }).format(new Date(`${value}-01T00:00:00`));
    const bills = monthlyBills(list, data.products, deliveryMonth, Boolean(organization?.gstin));
    page.innerHTML = `${head}<section class="panel table-panel">${tabs}<div class="toolbar delivery-toolbar"><select class="filter-select" id="delivery-month">${months.map(value => `<option value="${value}" ${value === deliveryMonth ? 'selected' : ''}>${esc(label(value))}</option>`).join('')}</select><span class="role-tag">${esc(t('{count} customers to bill', { count: bills.length }))}</span></div><div class="table-scroll"><table><thead><tr><th>${t('Customer')}</th><th>${t('Days')}</th><th>${t('Cans')}</th><th>${t('Amount')}</th><th></th></tr></thead><tbody>${bills.length ? bills.map(bill => `<tr><td><strong>${esc(customer(bill.customerId).name)}</strong></td><td>${bill.days}</td><td>${bill.cans}</td><td><strong>${money(bill.total)}</strong></td><td><button class="button small-button" data-bill-customer="${esc(bill.customerId)}">${t('Make bill')}</button></td></tr>`).join('') : `<tr><td colspan="5" class="empty">${t('Nothing to bill for this month.')}</td></tr>`}</tbody></table></div></section>`;
    page.querySelector('#delivery-month').addEventListener('change', event => { deliveryMonth = event.target.value; renderDeliveries(); });
    return;
  }
  if (deliveryTab === 'Jars & deposits') {
    const ids = [...new Set([...list.map(item => item.customerId), ...(data.deposits || []).map(item => item.customerId)])];
    const rows = ids.map(id => ({ id, name: customer(id).name, jars: jarsHeld(list, id), deposit: depositHeld(data.deposits || [], id) })).sort((a, b) => b.jars - a.jars || a.name.localeCompare(b.name));
    page.innerHTML = `${head}<section class="panel table-panel">${tabs}<div class="table-scroll"><table><thead><tr><th>${t('Customer')}</th><th>${t('Jars held')}</th><th>${t('Deposit')}</th><th></th></tr></thead><tbody>${rows.length ? rows.map(row => `<tr><td><strong>${esc(row.name)}</strong></td><td><strong>${row.jars}</strong></td><td>${money(row.deposit.amount)}${row.deposit.jars ? `<div class="muted-cell">${esc(t('for {count} jars', { count: row.deposit.jars }))}</div>` : ''}</td><td><button class="button secondary small-button" data-deposit-customer="${esc(row.id)}">${t('Deposit')}</button></td></tr>`).join('') : `<tr><td colspan="4" class="empty">${t('No deliveries yet.')}</td></tr>`}</tbody></table></div></section>`;
    return;
  }
  // Day: a row per regular customer and per customer delivered to that day.
  const can = data.products.find(item => item.id === deliveryProduct) || defaultCan();
  deliveryProduct = can.id;
  const onDay = list.filter(item => item.date === deliveryDate && item.productId === can.id);
  const ids = [...new Set([...regularCustomers(list, data.customers, deliveryDate).map(item => item.id), ...onDay.map(item => item.customerId), ...deliveryExtra])];
  const rows = ids.map(id => ({ person: customer(id), id, entry: onDay.find(item => item.customerId === id) })).sort((a, b) => a.person.name.localeCompare(b.person.name));
  const others = data.customers.filter(item => !ids.includes(item.id));
  page.innerHTML = `${head}<section class="panel table-panel">${tabs}<div class="toolbar delivery-toolbar"><input type="date" class="filter-select" id="delivery-date" value="${esc(deliveryDate)}" max="${isoToday()}"><select class="filter-select" id="delivery-product" aria-label="${esc(t('Product'))}">${data.products.filter(item => !isService(item)).map(item => `<option value="${esc(item.id)}" ${item.id === can.id ? 'selected' : ''}>${esc(item.name)}</option>`).join('')}</select>${others.length ? `<select class="filter-select" id="delivery-add"><option value="">${t('+ Add customer')}</option>${others.map(item => `<option value="${esc(item.id)}">${esc(item.name)}</option>`).join('')}</select>` : ''}</div><div class="table-scroll"><table class="delivery-table"><thead><tr><th>${t('Customer')}</th><th>${t('Jars held')}</th><th>${t('Cans delivered')}</th><th>${t('Empties returned')}</th></tr></thead><tbody>${rows.length ? rows.map(row => `<tr data-delivery-row="${esc(row.id)}" data-entry="${esc(row.entry?.id || '')}"><td><strong>${esc(row.person.name)}</strong><div class="muted-cell">${esc(row.person.address || '')}</div>${row.entry?.documentId ? `<div class="muted-cell">${esc(t('Billed on {id}', { id: row.entry.documentId }))}</div>` : ''}</td><td>${jarsHeld(list, row.id)}</td><td><input class="price-input" type="number" min="0" step="1" inputmode="numeric" name="qty" value="${row.entry ? row.entry.qty : ''}" ${row.entry?.documentId ? 'disabled' : ''} aria-label="${esc(t('Cans delivered to {name}', { name: row.person.name }))}"></td><td><input class="price-input" type="number" min="0" step="1" inputmode="numeric" name="empties" value="${row.entry ? row.entry.empties : ''}" ${row.entry?.documentId ? 'disabled' : ''} aria-label="${esc(t('Empties returned by {name}', { name: row.person.name }))}"></td></tr>`).join('') : `<tr><td colspan="4" class="empty">${t('No regular customers yet. Add a customer above to start.')}</td></tr>`}</tbody></table></div><div class="modal-actions delivery-save"><button class="button" data-action="save-deliveries">${t('Save deliveries')}</button></div></section>`;
  page.querySelector('#delivery-date').addEventListener('change', event => { deliveryDate = event.target.value || isoToday(); deliveryExtra = []; renderDeliveries(); });
  page.querySelector('#delivery-product').addEventListener('change', event => { deliveryProduct = event.target.value; renderDeliveries(); });
  page.querySelector('#delivery-add')?.addEventListener('change', event => { if (event.target.value) { deliveryExtra.push(event.target.value); renderDeliveries(); } });
}
async function saveDeliveries(button) {
  if (planBlocked()) return;
  const save = [];
  const remove = [];
  page.querySelectorAll('[data-delivery-row]').forEach(row => {
    const qty = Math.max(0, Number(row.querySelector('[name="qty"]').value) || 0);
    const empties = Math.max(0, Math.round(Number(row.querySelector('[name="empties"]').value) || 0));
    const existing = (data.deliveries || []).find(item => item.id === row.dataset.entry);
    if (existing?.documentId) return;
    if (!qty && !empties) { if (existing) remove.push(existing.id); return; }
    save.push({ id: existing?.id || `DL-${crypto.randomUUID().slice(0, 8).toUpperCase()}`, customerId: row.dataset.deliveryRow, productId: deliveryProduct, date: deliveryDate, qty, empties, note: existing?.note || '', documentId: '' });
  });
  if (!save.length && !remove.length) { toast(t('Enter the cans delivered or empties returned.')); return; }
  button.disabled = true;
  try {
    if (save.length) await saveWorkspaceRecords(supabaseClient, profile, 'deliveries', save);
    for (const id of remove) await deleteDelivery(supabaseClient, profile.organization_id, id);
    data = await loadWorkspace(supabaseClient, profile);
    deliveryExtra = [];
    render();
    toast(t('Deliveries saved for {date}', { date: date(deliveryDate) }));
  } catch (error) { button.disabled = false; toast(errorMessage(error, t('Save failed. Try again.'))); }
}
async function billCustomer(customerId) {
  if (planBlocked()) return;
  const bill = monthlyBills(data.deliveries || [], data.products, deliveryMonth, Boolean(organization?.gstin)).find(item => item.customerId === customerId);
  if (!bill) return;
  if (!confirm(t('Make an invoice for {name}: {cans} cans, {amount}?', { name: customer(customerId).name, cans: bill.cans, amount: money(bill.total) }))) return;
  try {
    const today = isoToday();
    const due = new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10);
    const id = await billDeliveries(supabaseClient, profile.organization_id, { customerId, date: today, due, gst: Boolean(organization?.gstin), lines: bill.lines, deliveryIds: bill.deliveryIds });
    data = await loadWorkspace(supabaseClient, profile);
    render();
    toast(t('Invoice {id} made', { id }));
  } catch (error) { toast(errorMessage(error, t('Could not make the bill. Check that the cans are in stock, then try again.'))); }
}
// A deposit taken for jars, or refunded when jars come back for good.
function openDepositForm(customerId) {
  if (planBlocked()) return;
  const held = depositHeld(data.deposits || [], customerId);
  showModal(t('Jar deposit'), `${customer(customerId).name} · ${t('{amount} held for {count} jars', { amount: money(held.amount), count: held.jars })}`, `<div class="form-grid"><div class="field"><label for="deposit-kind">${t('Deposit')}</label><select id="deposit-kind" name="kind"><option value="taken">${t('Taken')}</option><option value="refunded">${t('Refunded')}</option></select></div><div class="field"><label for="deposit-jars">${t('Jars')}</label><input id="deposit-jars" name="jars" type="number" min="0" step="1" value="1" required></div><div class="field"><label for="deposit-amount">${t('Amount (₹) *')}</label><input id="deposit-amount" name="amount" type="number" min="1" step="any" required></div><div class="field"><label for="deposit-date">${t('Date')}</label><input id="deposit-date" name="date" type="date" value="${isoToday()}" max="${isoToday()}" required></div><div class="field"><label for="deposit-method">${t('Paid by')}</label><select id="deposit-method" name="method">${paymentMethods.map(method => `<option value="${method}">${t(method)}</option>`).join('')}</select></div><div class="field"><label for="deposit-note">${t('Note')}</label><input id="deposit-note" name="note" maxlength="200"></div></div>`, t('Save deposit'), async values => {
    const sign = values.get('kind') === 'refunded' ? -1 : 1;
    const amount = Number(values.get('amount'));
    if (!(amount > 0)) throw new Error(t('Enter an amount above zero.'));
    const entry = { id: `JD-${crypto.randomUUID().slice(0, 8).toUpperCase()}`, customerId, date: String(values.get('date')), jars: sign * Math.round(Number(values.get('jars')) || 0), amount: sign * amount, method: String(values.get('method')), note: String(values.get('note') || '') };
    await saveWorkspaceRecords(supabaseClient, profile, 'deposits', [entry]);
    data = await loadWorkspace(supabaseClient, profile);
    closeModal(); render(); toast(t('Deposit saved'));
  });
}
// Projects (builders and contractors): each site's stages with planned dates, status and the amount
// paid at each stage, on a simple timeline. A stage named like a BOQ section can be billed from the
// site's quotation. Owner only.
function progressBar(percent) {
  return `<div class="progress" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${percent}"><span style="width:${percent}%"></span></div>`;
}
function renderProjects() {
  const stages = data.stages || [];
  const today = isoToday();
  const head = pageHead(t('Site progress'), t('Projects'), t('Each site’s stages, dates and stage payments.'), `<button class="button" data-action="new-project">${icons.plus} ${t('New project')}</button>`);
  const project = projectId && stages.some(stage => stage.customerId === projectId) ? projectId : '';
  if (!project) {
    const list = projectList(stages, data.customers, today);
    page.innerHTML = `${head}${list.length ? `<div class="project-grid">${list.map(item => { const progress = item.progress; return `<button class="panel project-card" type="button" data-open-project="${esc(item.customerId)}"><strong>${esc(item.name)}</strong><span class="muted-cell">${esc(customer(item.customerId).address || '')}</span>${progressBar(progress.percent)}<span>${esc(t('{done} of {total} stages done ({percent}%)', { done: progress.done, total: progress.total, percent: progress.percent }))}</span>${progress.current ? `<span class="muted-cell">${esc(t('Now: {stage}', { stage: progress.current.name }))}</span>` : ''}${progress.late.length ? `<span class="status overdue">${esc(t('{count} stages late', { count: progress.late.length }))}</span>` : ''}</button>`; }).join('')}</div>` : `<section class="panel"><div class="empty">${t('No projects yet. Start one for a site with the usual stages, or with the sections of its quotation.')}</div></section>`}`;
    return;
  }
  const own = stagesOf(stages, project);
  const progress = projectProgress(own, today);
  const boq = sectionQuotation(data.documents, project);
  const row = (stage, index) => {
    const bar = stageBar(stage, own);
    const late = stage.status !== 'Done' && stage.end && stage.end < today;
    const billable = boq?.sections.includes(stage.name);
    return `<tr><td>${index + 1}</td><td><strong>${esc(stage.name)}</strong>${stage.note ? `<div class="muted-cell">${esc(stage.note)}</div>` : ''}</td><td>${stage.start || stage.end ? `${shortDate(stage.start) || '—'} – ${shortDate(stage.end) || '—'}` : '—'}${late ? `<div class="status overdue">${t('Late')}</div>` : ''}</td><td class="timeline-cell">${bar ? `<div class="timeline"><span class="${stage.status === 'Done' ? 'done' : late ? 'late' : stage.status === 'Running' ? 'running' : ''}" style="left:${bar.left}%;width:${bar.width}%"></span></div>` : ''}</td><td><select class="filter-select" data-stage-status="${esc(stage.id)}" aria-label="${esc(t('Status of {stage}', { stage: stage.name }))}">${stageStatuses.map(status => `<option value="${status}" ${stage.status === status ? 'selected' : ''}>${t(status)}</option>`).join('')}</select></td><td>${stage.amount ? money(stage.amount) : '—'}</td><td><div class="reminder-actions">${billable ? `<button class="button secondary small-button" data-bill-stage="${esc(stage.id)}">${t('Bill')}</button>` : ''}<button class="button secondary small-button" data-edit-stage="${esc(stage.id)}">${t('Edit')}</button></div></td></tr>`;
  };
  page.innerHTML = `${pageHead(t('Site progress'), customer(project).name, customer(project).address || '', `<div class="head-actions"><button class="button secondary" data-action="all-projects">${t('All projects')}</button><button class="button" data-action="new-stage">${icons.plus} ${t('Add stage')}</button></div>`)}<section class="panel project-summary">${progressBar(progress.percent)}<span>${esc(t('{done} of {total} stages done ({percent}%)', { done: progress.done, total: progress.total, percent: progress.percent }))}</span>${progress.amount ? `<span>${esc(t('Stage payments: {done} of {total}', { done: money(progress.amountDone), total: money(progress.amount) }))}</span>` : ''}${boq ? `<span class="muted-cell">${esc(t('Stages named like the sections of {id} can be billed from it.', { id: boq.quotation.id }))}</span>` : ''}</section><section class="panel table-panel"><div class="table-scroll"><table><thead><tr><th>#</th><th>${t('Stage')}</th><th>${t('Planned')}</th><th>${t('Timeline')}</th><th>${t('Status')}</th><th>${t('Amount')}</th><th></th></tr></thead><tbody>${own.map(row).join('')}</tbody></table></div></section>`;
}
function openProjectForm() {
  if (planBlocked()) return;
  const sites = data.customers.filter(item => item.id !== walkInCustomerId && !(data.stages || []).some(stage => stage.customerId === item.id));
  if (!sites.length) { toast(t('Add the client as a customer first.')); return; }
  showModal(t('New project'), t('Choose the site and how to start its stages. You can change them later.'), `<div class="form-grid"><div class="field full"><label for="project-customer">${t('Site / client *')}</label><select id="project-customer" name="customerId" required>${sites.map(item => `<option value="${esc(item.id)}">${esc(item.name)}${item.purifier ? ` · ${esc(item.purifier)}` : ''}</option>`).join('')}</select></div><div class="field full"><label for="project-start">${t('Start with')}</label><select id="project-start" name="start"><option value="template">${t('The usual stages (Foundation to Finishing)')}</option><option value="quotation">${t('The sections of the site’s latest quotation')}</option><option value="empty">${t('No stages, I will add them')}</option></select></div></div>`, t('Create project'), async values => {
    const customerId = String(values.get('customerId'));
    const start = String(values.get('start'));
    const boq = sectionQuotation(data.documents, customerId);
    if (start === 'quotation' && !boq) throw new Error(t('This site has no quotation in sections yet. Choose the usual stages instead.'));
    const names = start === 'template' ? stageTemplate : start === 'quotation' ? boq.sections : [];
    const stages = names.map((name, index) => ({ id: `ST-${crypto.randomUUID().slice(0, 8).toUpperCase()}`, customerId, name, start: '', end: '', status: 'Not started', amount: 0, order: index + 1, note: '' }));
    if (stages.length) await saveWorkspaceRecords(supabaseClient, profile, 'stages', stages);
    data = await loadWorkspace(supabaseClient, profile);
    projectId = customerId;
    closeModal();
    if (!stages.length) { render(); openStageForm(null, customerId); return; }
    render(); toast(t('Project started'));
  });
}
function openStageForm(stage = null, customerId = projectId) {
  if (planBlocked()) return;
  const own = stagesOf(data.stages || [], customerId);
  const item = stage || { name: '', start: '', end: '', status: 'Not started', amount: '', note: '', order: (own[own.length - 1]?.order || 0) + 1 };
  showModal(stage ? t('Edit stage') : t('Add stage'), customer(customerId).name, `<div class="form-grid"><div class="field full"><label for="stage-name">${t('Stage *')}</label><input id="stage-name" name="name" required maxlength="80" list="stage-names" value="${esc(item.name)}"><datalist id="stage-names">${stageTemplate.map(name => `<option value="${esc(name)}">`).join('')}</datalist></div><div class="field"><label for="stage-start">${t('Planned start')}</label><input id="stage-start" name="start" type="date" value="${esc(item.start)}"></div><div class="field"><label for="stage-end">${t('Planned end')}</label><input id="stage-end" name="end" type="date" value="${esc(item.end)}"></div><div class="field"><label for="stage-status">${t('Status')}</label><select id="stage-status" name="status">${stageStatuses.map(status => `<option value="${status}" ${item.status === status ? 'selected' : ''}>${t(status)}</option>`).join('')}</select></div><div class="field"><label for="stage-amount">${t('Stage payment (₹)')}</label><input id="stage-amount" name="amount" type="number" min="0" step="any" value="${esc(String(item.amount || ''))}"></div><div class="field"><label for="stage-order">${t('Order')}</label><input id="stage-order" name="order" type="number" min="0" step="1" value="${esc(String(item.order))}"></div><div class="field full"><label for="stage-note">${t('Note')}</label><input id="stage-note" name="note" maxlength="200" value="${esc(item.note || '')}"></div>${stage ? `<div class="field full"><button class="button secondary danger-text" type="button" data-delete-stage="${esc(stage.id)}">${t('Delete stage')}</button></div>` : ''}</div>`, t('Save stage'), async values => {
    const name = String(values.get('name') || '').trim();
    const start = String(values.get('start') || '');
    const end = String(values.get('end') || '');
    if (!name) throw new Error(t('Enter the stage name.'));
    if (start && end && end < start) throw new Error(t('The planned end cannot be before the start.'));
    const status = String(values.get('status'));
    const entry = { id: stage?.id || `ST-${crypto.randomUUID().slice(0, 8).toUpperCase()}`, customerId, name, start, end, status, doneOn: status === 'Done' ? (stage?.doneOn || isoToday()) : '', amount: Math.max(0, Number(values.get('amount')) || 0), order: Math.round(Number(values.get('order')) || 0), note: String(values.get('note') || '') };
    await saveWorkspaceRecords(supabaseClient, profile, 'stages', [entry]);
    data = await loadWorkspace(supabaseClient, profile);
    projectId = customerId;
    closeModal(); render(); toast(t('Stage saved'));
  });
}
async function setStageStatus(id, status, select) {
  const stage = (data.stages || []).find(item => item.id === id);
  if (!stage) return;
  if (planBlocked()) { select.value = stage.status; return; }
  try {
    await saveWorkspaceRecords(supabaseClient, profile, 'stages', [{ ...stage, status, doneOn: status === 'Done' ? (stage.doneOn || isoToday()) : '' }]);
    data = await loadWorkspace(supabaseClient, profile);
    render();
    toast(t('{stage} marked {status}', { stage: stage.name, status: t(status).toLowerCase() }));
  } catch (error) { select.value = stage.status; toast(errorMessage(error, t('Save failed. Try again.'))); }
}
async function removeStage(id) {
  if (planBlocked()) return;
  if (!confirm(t('Delete this stage?'))) return;
  try { await deleteLabourRecord(supabaseClient, profile.organization_id, 'project_stages', id); data = await loadWorkspace(supabaseClient, profile); closeModal(); render(); toast(t('Stage deleted')); }
  catch (error) { toast(errorMessage(error, t('Try again.'))); }
}
function billStage(id) {
  const stage = (data.stages || []).find(item => item.id === id);
  const boq = stage && sectionQuotation(data.documents, stage.customerId);
  if (!boq) return;
  openSaleForm('Invoice', boq.quotation, [stage.name]);
}
// Rooms (homestays, hotels and lodges): today's arrivals, guests staying and departures, a room
// calendar, the guest register for the police, and rooms with their housekeeping status. Checking
// out bills the nights (and any extras) as a GST invoice and marks the room for cleaning. Owner only.
const stayTabs = [msg('Today'), msg('Calendar'), msg('Guest register'), msg('Rooms')];
const isStaysBusiness = () => (organization?.business_types || []).some(type => stayTrades.includes(type));
const newId = prefix => `${prefix}-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
function roomName(id) { return (data.rooms || []).find(room => room.id === id)?.name || t('Removed room'); }
function renderStays() {
  const rooms = data.rooms || [];
  const bookings = data.bookings || [];
  const today = isoToday();
  const tabs = `<div class="tabs">${stayTabs.map(tab => `<button class="tab ${stayTab === tab ? 'active' : ''}" data-stay-tab="${tab}">${t(tab)}</button>`).join('')}</div>`;
  const head = pageHead(t('Homestay, hotel or lodge'), t('Rooms'), t('Bookings, the room calendar, the guest register and housekeeping.'), `<div class="head-actions"><button class="button secondary" data-action="new-room">${icons.plus} ${t('Add room')}</button>${rooms.length ? `<button class="button" data-action="new-booking">${icons.plus} ${t('New booking')}</button>` : ''}</div>`);
  if (!rooms.length) { page.innerHTML = `${head}<section class="panel table-panel">${tabs}<div class="empty">${t('Add your rooms first: a name or number, the room tariff product and the rate per night.')}</div></section>`; return; }
  const guestCell = booking => `<strong>${esc(customer(booking.customerId).name)}</strong><div class="muted-cell">${esc(customer(booking.customerId).phone)} · ${esc(t('{adults} adults', { adults: booking.adults }))}${booking.children ? ` · ${esc(t('{children} children', { children: booking.children }))}` : ''}</div>`;
  const stayCell = booking => `${shortDate(booking.checkIn)} – ${shortDate(booking.checkOut)} · ${esc(t('{nights} nights', { nights: nightsBetween(booking.checkIn, booking.checkOut) }))}`;
  if (stayTab === 'Rooms') {
    page.innerHTML = `${head}<section class="panel table-panel">${tabs}<div class="table-scroll"><table><thead><tr><th>${t('Room')}</th><th>${t('Billed as')}</th><th>${t('Rate per night')}</th><th>${t('Beds')}</th><th>${t('Housekeeping')}</th><th></th></tr></thead><tbody>${sortedRooms(rooms).map(room => `<tr><td><strong>${esc(room.name)}</strong>${room.note ? `<div class="muted-cell">${esc(room.note)}</div>` : ''}</td><td>${esc(product(room.productId).name)}</td><td>${money(room.rate)}</td><td>${room.beds}</td><td><select class="filter-select" data-room-status="${esc(room.id)}" aria-label="${esc(t('Housekeeping for {room}', { room: room.name }))}">${roomStatuses.map(status => `<option value="${status}" ${room.status === status ? 'selected' : ''}>${t(status)}</option>`).join('')}</select></td><td><button class="button secondary small-button" data-edit-room="${esc(room.id)}">${t('Edit')}</button></td></tr>`).join('')}</tbody></table></div></section>`;
    return;
  }
  if (stayTab === 'Calendar') {
    const start = stayStart || today;
    const calendar = roomCalendar(rooms, bookings, start, 14);
    const cell = (room, item) => {
      const booking = item.booking;
      if (!booking) return `<td><button class="stay-cell free" data-book-room="${esc(room.id)}" data-book-date="${item.date}" aria-label="${esc(t('Book {room} on {date}', { room: room.name, date: shortDate(item.date) }))}"></button></td>`;
      const first = booking.checkIn === item.date || item.date === start;
      return `<td><button class="stay-cell ${booking.status === 'Checked in' ? 'in' : 'booked'}" data-edit-booking="${esc(booking.id)}" title="${esc(`${customer(booking.customerId).name} · ${shortDate(booking.checkIn)} – ${shortDate(booking.checkOut)}`)}">${first ? esc(customer(booking.customerId).name.split(' ')[0]) : ''}</button></td>`;
    };
    page.innerHTML = `${head}<section class="panel table-panel">${tabs}<div class="week-bar"><button class="button secondary small-button" data-stay-week="-7">← ${t('Earlier')}</button><strong>${shortDate(calendar.dates[0])} – ${shortDate(calendar.dates[calendar.dates.length - 1])}</strong><button class="button secondary small-button" data-stay-week="7">${t('Later')} →</button><span class="muted-cell">${t('Tap a free day to book it.')}</span></div><div class="table-scroll"><table class="stay-calendar"><thead><tr><th>${t('Room')}</th>${calendar.dates.map(date => `<th class="${date === today ? 'today' : ''}">${esc(new Intl.DateTimeFormat(dateLocale, { weekday: 'short' }).format(new Date(`${date}T00:00:00`)))}<br>${Number(date.slice(8))}</th>`).join('')}</tr></thead><tbody>${calendar.rows.map(row => `<tr><th>${esc(row.room.name)}${row.room.status !== 'Clean' ? `<div class="status ${row.room.status === 'Dirty' ? 'pending' : 'overdue'}">${t(row.room.status)}</div>` : ''}</th>${row.cells.map(item => cell(row.room, item)).join('')}</tr>`).join('')}</tbody></table></div></section>`;
    return;
  }
  if (stayTab === 'Guest register') {
    const month = stayMonth || today.slice(0, 7);
    const rows = guestRegister(bookings, `${month}-01`, `${month}-31`);
    page.innerHTML = `${head}<section class="panel table-panel">${tabs}<div class="week-bar"><label>${t('Month')} <input type="month" id="stay-month" value="${esc(month)}"></label><button class="button secondary small-button" data-action="export-register" ${rows.length ? '' : 'disabled'}>${icons.download} ${t('Download register (Excel)')}</button><span class="muted-cell">${t('Keep this register for the police. Foreign guests also need Form C within 24 hours.')}</span></div>${rows.length ? `<div class="table-scroll"><table><thead><tr><th>#</th><th>${t('Guest')}</th><th>${t('ID proof')}</th><th>${t('Room')}</th><th>${t('Stay')}</th><th>${t('From / to')}</th><th>${t('Purpose')}</th></tr></thead><tbody>${rows.map((booking, index) => `<tr><td>${index + 1}</td><td>${guestCell(booking)}<div class="muted-cell">${esc(customer(booking.customerId).address || '')}</div></td><td>${esc(t(booking.idType || 'Other'))}<div class="muted-cell">${esc(booking.idNumber || '—')}${booking.nationality === 'Foreign' ? ` · <span class="status overdue">${t('Foreign')}</span>` : ''}</div></td><td>${esc(roomName(booking.roomId))}</td><td>${stayCell(booking)}</td><td>${esc(booking.comingFrom || '—')} → ${esc(booking.goingTo || '—')}</td><td>${esc(booking.purpose || '—')}</td></tr>`).join('')}</tbody></table></div>` : `<div class="empty">${t('No guests checked in this month.')}</div>`}</section>`;
    return;
  }
  const board = dayBoard(rooms, bookings, today);
  const list = (title, items, action) => `<section class="panel table-panel"><div class="panel-head"><div class="panel-title">${title} (${items.length})</div></div>${items.length ? `<div class="table-scroll"><table><tbody>${items.map(booking => `<tr><td>${guestCell(booking)}</td><td><strong>${esc(roomName(booking.roomId))}</strong></td><td>${stayCell(booking)}${booking.advance ? `<div class="muted-cell">${esc(t('Advance {amount}', { amount: money(booking.advance) }))}</div>` : ''}</td><td><div class="reminder-actions">${action(booking)}<button class="button secondary small-button" data-edit-booking="${esc(booking.id)}">${t('Edit')}</button></div></td></tr>`).join('')}</tbody></table></div>` : `<div class="empty">${t('None')}</div>`}</section>`;
  page.innerHTML = `${head}<section class="panel table-panel">${tabs}</section><section class="metrics">${metric(t('Occupancy tonight'), `${board.occupancy}%`, t('{free} rooms free', { free: board.free.length }), icons.calendar)}${metric(t('Arriving'), String(board.arrivals.length), t('To check in today'), icons.person)}${metric(t('Staying'), String(board.inHouse.length), t('Guests checked in'), icons.person)}${metric(t('To clean'), String(board.dirty.length), board.dirty.map(room => room.name).join(', ') || t('All rooms clean'), icons.service)}</section>${list(t('Check-outs due'), board.departures, booking => `<button class="button small-button" data-check-out="${esc(booking.id)}">${t('Check out & bill')}</button>`)}${list(t('Arriving today'), board.arrivals, booking => `<button class="button small-button" data-check-in="${esc(booking.id)}">${t('Check in')}</button>`)}${list(t('Staying now'), board.inHouse.filter(booking => !board.departures.includes(booking)), booking => `<button class="button secondary small-button" data-check-out="${esc(booking.id)}">${t('Check out & bill')}</button>`)}${list(t('Coming up'), board.upcoming.slice(0, 20), () => '')}${board.dirty.length ? `<section class="panel"><div class="panel-head"><div class="panel-title">${t('Rooms to clean')}</div></div><div class="reminder-actions">${board.dirty.map(room => `<button class="button secondary small-button" data-room-clean="${esc(room.id)}">${esc(t('Mark {room} clean', { room: room.name }))}</button>`).join('')}</div></section>` : ''}`;
}
function openRoomForm(room = null) {
  if (planBlocked()) return;
  const tariffs = data.products.filter(item => isService(item));
  if (!tariffs.length) { toast(t('Add a room tariff product first, for example "Room rent - standard room (per night)" from the ready-made list.')); return; }
  const preferred = tariffs.find(item => item.unit === 'Night') || tariffs[0];
  const item = room || { name: '', productId: preferred.id, rate: price(preferred), beds: 2, status: 'Clean', note: '', order: (data.rooms || []).length + 1 };
  const used = room && (data.bookings || []).some(booking => booking.roomId === room.id);
  showModal(room ? t('Edit room') : t('Add room'), t('The room’s nights are billed with its tariff product at its rate.'), `<div class="form-grid"><div class="field"><label for="room-name">${t('Room name or number *')}</label><input id="room-name" name="name" required maxlength="40" value="${esc(item.name)}" placeholder="${esc(t('e.g. 101 or Garden cottage'))}"></div><div class="field"><label for="room-product">${t('Billed as *')}</label><select id="room-product" name="productId">${tariffs.sort((a, b) => Number(b.unit === 'Night') - Number(a.unit === 'Night')).map(entry => `<option value="${esc(entry.id)}" data-price="${price(entry)}" ${entry.id === item.productId ? 'selected' : ''}>${esc(entry.name)}</option>`).join('')}</select></div><div class="field"><label for="room-rate">${t('Rate per night (₹) *')}</label><input id="room-rate" name="rate" type="number" min="0" step="any" required value="${esc(String(item.rate))}"></div><div class="field"><label for="room-beds">${t('Beds')}</label><input id="room-beds" name="beds" type="number" min="1" max="50" step="1" value="${esc(String(item.beds))}"></div><div class="field"><label for="room-status">${t('Housekeeping')}</label><select id="room-status" name="status">${roomStatuses.map(status => `<option value="${status}" ${item.status === status ? 'selected' : ''}>${t(status)}</option>`).join('')}</select></div><div class="field"><label for="room-order">${t('Order')}</label><input id="room-order" name="order" type="number" step="1" value="${esc(String(item.order))}"></div><div class="field full"><label for="room-note">${t('Note')}</label><input id="room-note" name="note" maxlength="200" value="${esc(item.note)}" placeholder="${esc(t('e.g. AC, sea view, first floor'))}"></div>${room && !used ? `<div class="field full"><button class="button secondary danger-text" type="button" data-delete-room="${esc(room.id)}">${t('Delete room')}</button></div>` : ''}</div>`, t('Save room'), async values => {
    const name = String(values.get('name') || '').trim();
    if (!name) throw new Error(t('Enter the room name or number.'));
    if ((data.rooms || []).some(entry => entry.id !== room?.id && entry.name.toLowerCase() === name.toLowerCase())) throw new Error(t('There is already a room with this name.'));
    await save('rooms', [{ id: room?.id || newId('RM'), name, productId: String(values.get('productId')), rate: Number(values.get('rate')) || 0, beds: Number(values.get('beds')) || 1, status: String(values.get('status')), note: String(values.get('note') || ''), order: Number(values.get('order')) || 0 }]);
    data = await loadWorkspace(supabaseClient, profile);
    closeModal(); render(); toast(t('Room saved'));
  });
  const modal = document.getElementById('modal-root');
  if (!room) modal.querySelector('#room-product').addEventListener('change', event => { modal.querySelector('#room-rate').value = event.target.selectedOptions[0].dataset.price || '0'; });
}
async function removeRoom(id) {
  if (planBlocked()) return;
  if (!confirm(t('Delete this room?'))) return;
  try { await deleteLabourRecord(supabaseClient, profile.organization_id, 'rooms', id); data = await loadWorkspace(supabaseClient, profile); closeModal(); render(); toast(t('Room deleted')); }
  catch (error) { toast(errorMessage(error, t('Try again.'))); }
}
async function setRoomStatus(id, status, select) {
  const room = (data.rooms || []).find(item => item.id === id);
  if (!room) return;
  if (planBlocked()) { if (select) select.value = room.status; return; }
  try {
    await save('rooms', [{ ...room, status }]);
    data = await loadWorkspace(supabaseClient, profile);
    render(); toast(t('{room} marked {status}', { room: room.name, status: t(status).toLowerCase() }));
  } catch (error) { if (select) select.value = room.status; toast(errorMessage(error, t('Save failed. Try again.'))); }
}
function openBookingForm(booking = null, preset = {}) {
  if (planBlocked()) return;
  const rooms = sortedRooms(data.rooms || []);
  const today = isoToday();
  const item = booking || { roomId: preset.roomId || rooms[0]?.id || '', customerId: '', checkIn: preset.date || today, checkOut: addDays(preset.date || today, 1), adults: 2, children: 0, status: 'Booked', advance: 0, idType: 'Aadhaar', idNumber: '', nationality: 'Indian', comingFrom: '', goingTo: '', purpose: '', note: '' };
  const guests = data.customers.filter(entry => entry.id !== walkInCustomerId);
  const closed = booking && (booking.status === 'Checked out' || booking.status === 'Cancelled');
  const guestField = booking ? `<div class="field full"><label>${t('Guest')}</label><input value="${esc(`${customer(booking.customerId).name} · ${customer(booking.customerId).phone}`)}" disabled></div>` : `<div class="field full"><label for="booking-guest">${t('Guest *')}</label><select id="booking-guest" name="customerId"><option value="">${t('New guest (enter below)')}</option>${guests.map(entry => `<option value="${esc(entry.id)}">${esc(entry.name)} · ${esc(entry.phone)}</option>`).join('')}</select></div><div class="field new-guest"><label for="guest-name">${t('Guest name')}</label><input id="guest-name" name="guestName" maxlength="160"></div><div class="field new-guest"><label for="guest-phone">${t('Phone number')}</label><input id="guest-phone" name="guestPhone" type="tel" inputmode="tel" maxlength="18"></div><div class="field full new-guest"><label for="guest-address">${t('Address')}</label><input id="guest-address" name="guestAddress" maxlength="300"></div>`;
  showModal(booking ? t('Booking') : t('New booking'), booking ? t(booking.status) : t('Hold a room for a guest. Check in when they arrive.'), `<div class="form-grid">${guestField}<div class="field"><label for="booking-room">${t('Room *')}</label><select id="booking-room" name="roomId">${rooms.map(room => `<option value="${esc(room.id)}" ${room.id === item.roomId ? 'selected' : ''}>${esc(room.name)} · ${money(room.rate)}</option>`).join('')}</select></div><div class="field"><label for="booking-advance">${t('Advance paid (₹)')}</label><input id="booking-advance" name="advance" type="number" min="0" step="any" value="${esc(String(item.advance || ''))}"></div><div class="field"><label for="booking-in">${t('Check-in *')}</label><input id="booking-in" name="checkIn" type="date" required value="${esc(item.checkIn)}"></div><div class="field"><label for="booking-out">${t('Check-out *')}</label><input id="booking-out" name="checkOut" type="date" required value="${esc(item.checkOut)}"></div><div class="field"><label for="booking-adults">${t('Adults')}</label><input id="booking-adults" name="adults" type="number" min="1" max="50" step="1" value="${esc(String(item.adults))}"></div><div class="field"><label for="booking-children">${t('Children')}</label><input id="booking-children" name="children" type="number" min="0" max="50" step="1" value="${esc(String(item.children))}"></div><div class="field"><label for="booking-id-type">${t('ID proof')}</label><select id="booking-id-type" name="idType">${idTypes.map(type => `<option value="${type}" ${item.idType === type ? 'selected' : ''}>${t(type)}</option>`).join('')}</select></div><div class="field"><label for="booking-id-number">${t('ID number')}</label><input id="booking-id-number" name="idNumber" maxlength="40" autocomplete="off" value="${esc(item.idNumber)}"></div><div class="field"><label for="booking-nationality">${t('Nationality')}</label><select id="booking-nationality" name="nationality">${nationalities.map(value => `<option value="${value}" ${item.nationality === value ? 'selected' : ''}>${t(value)}</option>`).join('')}</select></div><div class="field"><label for="booking-purpose">${t('Purpose of visit')}</label><input id="booking-purpose" name="purpose" maxlength="80" value="${esc(item.purpose)}" placeholder="${esc(t('e.g. Darshan, business, family'))}"></div><div class="field"><label for="booking-from">${t('Coming from')}</label><input id="booking-from" name="comingFrom" maxlength="80" value="${esc(item.comingFrom)}"></div><div class="field"><label for="booking-to">${t('Going to')}</label><input id="booking-to" name="goingTo" maxlength="80" value="${esc(item.goingTo)}"></div><div class="field full"><label for="booking-note">${t('Note')}</label><input id="booking-note" name="note" maxlength="200" value="${esc(item.note || '')}"></div>${booking && !closed ? `<div class="field full reminder-actions">${booking.status === 'Booked' ? `<button class="button secondary" type="button" data-check-in="${esc(booking.id)}">${t('Check in')}</button>` : `<button class="button secondary" type="button" data-check-out="${esc(booking.id)}">${t('Check out & bill')}</button>`}${booking.status === 'Booked' ? `<button class="button secondary danger-text" type="button" data-cancel-booking="${esc(booking.id)}">${t('Cancel booking')}</button>` : ''}</div>` : ''}${booking?.invoiceId ? `<div class="field full"><small>${esc(t('Billed on invoice {id}', { id: booking.invoiceId }))}</small></div>` : ''}</div>`, t('Save booking'), async values => {
    const roomId = String(values.get('roomId'));
    const checkIn = String(values.get('checkIn'));
    const checkOut = String(values.get('checkOut'));
    if (!(checkOut > checkIn)) throw new Error(t('Check-out must be after check-in.'));
    if (!closed && clashes(data.bookings || [], roomId, checkIn, checkOut, booking?.id).length) throw new Error(t('{room} is already booked for some of these nights.', { room: roomName(roomId) }));
    let customerId = booking?.customerId || String(values.get('customerId') || '');
    if (!customerId) {
      const name = String(values.get('guestName') || '').trim();
      const phone = validPhone(String(values.get('guestPhone') || ''));
      if (!name) throw new Error(t('Choose a guest or enter the new guest’s name.'));
      if (!phone) throw new Error(t('Enter a valid mobile number and country code.'));
      customerId = newId('C');
      const guest = { id: customerId, name, phone, email: '', address: String(values.get('guestAddress') || ''), type: 'Residential', installed: '', purifier: '', notes: '', gstin: '', state: '' };
      await save('customers', [guest]);
      data.customers.unshift(guest);
    }
    await save('bookings', [{ ...(booking || {}), id: booking?.id || newId('BK'), roomId, customerId, checkIn, checkOut, adults: Number(values.get('adults')) || 1, children: Number(values.get('children')) || 0, status: booking?.status || 'Booked', advance: Number(values.get('advance')) || 0, idType: String(values.get('idType')), idNumber: String(values.get('idNumber') || '').trim(), nationality: String(values.get('nationality')), comingFrom: String(values.get('comingFrom') || ''), goingTo: String(values.get('goingTo') || ''), purpose: String(values.get('purpose') || ''), note: String(values.get('note') || '') }]);
    data = await loadWorkspace(supabaseClient, profile);
    closeModal(); render(); toast(t('Booking saved'));
  });
  const modal = document.getElementById('modal-root');
  const guestSelect = modal.querySelector('#booking-guest');
  if (guestSelect) {
    const toggle = () => modal.querySelectorAll('.new-guest').forEach(field => { field.hidden = Boolean(guestSelect.value); });
    guestSelect.addEventListener('change', toggle);
    toggle();
  }
}
async function checkInBooking(id) {
  const booking = (data.bookings || []).find(item => item.id === id);
  if (!booking || planBlocked()) return;
  if (!booking.idNumber) { toast(t('Enter the guest’s ID proof number first, for the guest register.')); openBookingForm(booking); return; }
  try {
    await save('bookings', [{ ...booking, status: 'Checked in', checkedInAt: new Date().toISOString() }]);
    data = await loadWorkspace(supabaseClient, profile);
    closeModal(); render(); toast(t('{guest} checked in to {room}', { guest: customer(booking.customerId).name, room: roomName(booking.roomId) }));
  } catch (error) { toast(errorMessage(error, t('Save failed. Try again.'))); }
}
async function cancelBooking(id) {
  const booking = (data.bookings || []).find(item => item.id === id);
  if (!booking || planBlocked()) return;
  if (!confirm(t('Cancel this booking? The room becomes free for these nights.'))) return;
  try { await save('bookings', [{ ...booking, status: 'Cancelled' }]); data = await loadWorkspace(supabaseClient, profile); closeModal(); render(); toast(t('Booking cancelled')); }
  catch (error) { toast(errorMessage(error, t('Save failed. Try again.'))); }
}
function openCheckOut(id) {
  const booking = (data.bookings || []).find(item => item.id === id);
  const room = booking && (data.rooms || []).find(item => item.id === booking.roomId);
  if (!booking || !room || planBlocked()) return;
  const today = isoToday();
  // Leaving early or late bills the nights actually stayed.
  const leaving = booking.checkOut > today && today > booking.checkIn ? today : booking.checkOut < today ? today : booking.checkOut;
  const extras = data.products.filter(item => item.id !== room.productId);
  const extraRow = index => `<div class="field"><label for="extra-${index}">${t('Extra charge')}</label><select id="extra-${index}" name="extra-${index}"><option value="">—</option>${extras.map(item => `<option value="${esc(item.id)}" data-price="${price(item)}">${esc(item.name)} · ${money(price(item))}</option>`).join('')}</select></div><div class="field"><label for="extra-qty-${index}">${t('Qty')}</label><input id="extra-qty-${index}" name="extra-qty-${index}" type="number" min="0" step="any" value="1"></div>`;
  showModal(t('Check out & bill'), `${customer(booking.customerId).name} · ${room.name}`, `<div class="form-grid"><div class="field"><label for="checkout-date">${t('Check-out date')}</label><input id="checkout-date" name="checkOut" type="date" min="${esc(addDays(booking.checkIn, 1))}" value="${esc(leaving)}"></div><div class="field"><label>${t('Room')}</label><input value="${esc(`${product(room.productId).name} · ${money(room.rate)} ${t('per night')}`)}" disabled></div>${[0, 1, 2].map(extraRow).join('')}<div class="field"><label for="checkout-method">${t('Advance paid by')}</label><select id="checkout-method" name="method">${paymentMethods.map(method => `<option value="${method}">${t(method)}</option>`).join('')}</select><small>${booking.advance ? esc(t('The advance of {amount} is recorded as a payment on the invoice.', { amount: money(booking.advance) })) : esc(t('No advance was paid.'))}</small></div><div class="field"><label class="price-toggle"><input type="checkbox" name="gst" ${organization?.gstin ? 'checked' : 'disabled'}> ${t('Apply GST at each product’s rate')}</label></div></div>`, t('Make invoice'), async values => {
    const checkOut = String(values.get('checkOut'));
    if (!(checkOut > booking.checkIn)) throw new Error(t('Check-out must be after check-in.'));
    const stay = { ...booking, checkOut };
    const chosen = [0, 1, 2].map(index => ({ productId: String(values.get(`extra-${index}`) || ''), qty: Number(values.get(`extra-qty-${index}`)) || 0 })).filter(item => item.productId).map(item => ({ ...item, price: price(product(item.productId)) }));
    const items = stayBill(stay, room, chosen);
    const gst = values.has('gst');
    const invoiceId = await createSalesDocument(supabaseClient, { type: 'Invoice', customerId: booking.customerId, date: today, due: today, items, gst });
    if (booking.advance > 0 && invoiceId) {
      const total = taxBreakup(items.map(item => ({ ...item, gst: product(item.productId).gst })), { gstEnabled: gst }).total;
      await recordPayment(supabaseClient, { id: newId('PAY'), documentId: invoiceId, amount: Math.min(booking.advance, total), date: today, method: String(values.get('method')), note: t('Advance for the stay'), settles: booking.advance >= total - 0.5 });
    }
    await save('bookings', [{ ...stay, status: 'Checked out', checkedOutAt: new Date().toISOString(), invoiceId: String(invoiceId || '') }]);
    await save('rooms', [{ ...room, status: 'Dirty' }]);
    data = await loadWorkspace(supabaseClient, profile);
    closeModal(); render(); toast(t('Invoice {id} made. {room} is marked for cleaning.', { id: invoiceId || '', room: room.name }));
  });
}
function exportRegister() {
  const month = stayMonth || isoToday().slice(0, 7);
  const rows = guestRegister(data.bookings || [], `${month}-01`, `${month}-31`);
  if (!rows.length) return;
  downloadText({ name: `${organization?.name || 'tirufix'} guest register ${month}.csv`, text: `\uFEFF${registerCsv(rows, id => customer(id), roomName)}` });
}
// Counter billing (shops, restaurants, salons, stationery): scan a barcode, type a code or name, or
// tap a product to add it; take cash, UPI or card (or bill on credit) and print the bill. The bill
// is saved as an invoice with its payment. A code not found can be linked to a product. Owner only.
const isCounterBusiness = () => hasCounter(organization?.business_types || []);
function counterProducts() { return data.products.filter(item => price(item, 'customer') > 0 || item.category === 'Services'); }
function renderCounter() {
  const people = data.customers.filter(entry => entry.id !== walkInCustomerId);
  if (!counterCustomer || (counterCustomer !== walkInCustomerId && !people.some(entry => entry.id === counterCustomer))) counterCustomer = walkInCustomerId;
  if (counterGst === null) counterGst = Boolean(organization?.gstin);
  page.innerHTML = `${pageHead(t('Counter billing'), t('Counter'), t('Scan or tap items, take the payment and print the bill.'))}<div class="counter"><section class="panel counter-items"><div class="field"><label for="counter-scan">${t('Scan barcode or search')}</label><input id="counter-scan" autocomplete="off" value="${esc(counterSearch)}" placeholder="${esc(t('Scan, or type a name or code and press Enter'))}"></div><div class="counter-grid" id="counter-grid"></div></section><section class="panel counter-bill" id="counter-bill"></section></div>`;
  drawCounterTiles();
  drawCounterBill();
  document.getElementById('counter-scan').focus();
}
function drawCounterTiles() {
  const grid = document.getElementById('counter-grid');
  if (!grid) return;
  const items = searchProducts(counterProducts(), counterSearch, soldCounts(data.documents), 40);
  grid.innerHTML = items.length ? items.map(item => `<button class="counter-tile" type="button" data-counter-add="${esc(item.id)}"><strong>${esc(item.name)}</strong><span>${money(price(item, 'customer'))}${item.category !== 'Services' && typeof item.stock === 'number' ? ` · ${esc(t('{stock} in stock', { stock: item.stock }))}` : ''}</span></button>`).join('') : `<div class="empty">${data.products.length ? t('No product matches. Scan again or add the product in the catalogue.') : t('Add products to the catalogue first.')}</div>`;
}
function counterBill() {
  return taxBreakup(counterCart.map(line => ({ ...line, gst: product(line.productId).gst })), { gstEnabled: counterGst });
}
function drawCounterBill() {
  const box = document.getElementById('counter-bill');
  if (!box) return;
  const bill = counterBill();
  const people = data.customers.filter(entry => entry.id !== walkInCustomerId);
  const given = Number(counterGiven) || 0;
  const lines = counterCart.map(line => `<tr><td><strong>${esc(product(line.productId).name)}</strong><div class="muted-cell">${money(line.price)}</div></td><td><input class="counter-qty" type="number" min="0" step="${product(line.productId).category === 'Services' ? 'any' : '1'}" value="${line.qty}" data-counter-qty="${esc(line.productId)}" aria-label="${esc(t('Quantity of {name}', { name: product(line.productId).name }))}"></td><td class="money-cell">${money(line.qty * line.price - line.discount)}</td><td><button class="row-action" type="button" data-counter-remove="${esc(line.productId)}" aria-label="${esc(t('Remove {name}', { name: product(line.productId).name }))}">${icons.close}</button></td></tr>`).join('');
  const gst = bill.total - bill.taxable;
  box.innerHTML = `<div class="panel-head"><div class="panel-title">${esc(t('Bill · {count} items', { count: cartCount(counterCart) }))}</div>${counterCart.length ? `<button class="button secondary small-button" type="button" data-action="counter-clear">${t('Clear')}</button>` : ''}</div>${counterCart.length ? `<div class="table-scroll"><table class="counter-lines"><tbody>${lines}</tbody></table></div>` : `<div class="empty">${t('Scan or tap items to add them to the bill.')}</div>`}<div class="invoice-total counter-total">${gst ? `<div><span>${t('Taxable value')}</span><strong>${money(bill.taxable)}</strong></div><div><span>${t('GST (product rates)')}</span><strong>${money(gst)}</strong></div>` : ''}<div class="grand"><span>${t('Total')}</span><strong>${money(bill.total)}</strong></div></div><div class="form-grid"><div class="field full"><label for="counter-customer">${t('Customer')}</label><select id="counter-customer"><option value="${walkInCustomerId}">${t('Walk-in customer')}</option>${people.map(entry => `<option value="${esc(entry.id)}" ${entry.id === counterCustomer ? 'selected' : ''}>${esc(entry.name)} · ${esc(entry.phone)}</option>`).join('')}</select></div><div class="field full"><label>${t('Paid by')}</label><div class="method-chips">${counterMethods.map(method => `<label class="trade-check"><input type="radio" name="counter-method" value="${method}" ${counterMethod === method ? 'checked' : ''}> <span>${t(method === 'Credit' ? 'On credit (pay later)' : method)}</span></label>`).join('')}</div></div>${counterMethod === 'Cash' ? `<div class="field"><label for="counter-given">${t('Cash received (₹)')}</label><input id="counter-given" type="number" min="0" step="any" value="${esc(counterGiven)}"></div><div class="field"><label>${t('Change to give')}</label><strong class="counter-change" id="counter-change">${money(changeDue(bill.total, given))}</strong></div>` : ''}<div class="field full"><label class="price-toggle"><input type="checkbox" id="counter-gst" ${counterGst ? 'checked' : ''} ${organization?.gstin ? '' : 'disabled'}> ${t('Apply GST at each product’s rate')}</label></div></div><div class="counter-actions"><button class="button secondary" type="button" data-action="counter-save" ${counterCart.length ? '' : 'disabled'}>${t('Save bill')}</button><button class="button" type="button" data-action="counter-print" ${counterCart.length ? '' : 'disabled'}>${t('Save & print')}</button></div>`;
}
function counterAdd(id) {
  const item = data.products.find(entry => entry.id === id);
  if (!item) return;
  counterCart = addToCart(counterCart, id, price(item, 'customer'));
  drawCounterBill();
}
function counterScan(input) {
  const code = input.value.trim();
  if (!code) return;
  const found = productByCode(data.products, code);
  const matches = found ? [found] : searchProducts(counterProducts(), code, {}, 2);
  if (found || matches.length === 1) {
    counterAdd((found || matches[0]).id);
    input.value = ''; counterSearch = ''; drawCounterTiles();
    toast(t('{name} added', { name: (found || matches[0]).name }));
    return;
  }
  // A barcode that is not on any product yet: link it to one, so the next scan finds it.
  if (/^[0-9A-Za-z-]{6,}$/.test(code) && !matches.length) openLinkBarcode(code);
}
function openLinkBarcode(code) {
  if (planBlocked()) return;
  const unlinked = data.products.filter(item => !item.barcode).sort((a, b) => a.name.localeCompare(b.name));
  if (!unlinked.length) { toast(t('No product has barcode {code}.', { code })); return; }
  showModal(t('New barcode'), t('No product has barcode {code}. Choose the product it is on; next time the scan adds it.', { code }), `<div class="form-grid"><div class="field full"><label for="link-product">${t('Product')}</label><select id="link-product" name="productId">${unlinked.map(item => `<option value="${esc(item.id)}">${esc(item.name)}</option>`).join('')}</select></div></div>`, t('Link & add to bill'), async values => {
    const item = data.products.find(entry => entry.id === String(values.get('productId')));
    if (!item) return;
    await save('products', [{ ...item, barcode: cleanCode(code) }]);
    item.barcode = cleanCode(code);
    closeModal();
    counterSearch = '';
    renderCounter();
    counterAdd(item.id);
    toast(t('Barcode linked to {name}', { name: item.name }));
  });
}
async function saveCounterBill(print) {
  if (!counterCart.length || planBlocked()) return;
  const short = shortStock(counterCart, data.products);
  if (short.length) { const item = product(short[0].productId); toast(t('Only {stock} of {name} in stock. Add the stock in Purchases first.', { stock: item.stock, name: item.name })); return; }
  if (counterMethod === 'Credit' && counterCustomer === walkInCustomerId) { toast(t('Choose the customer for a bill on credit.')); return; }
  const button = document.querySelector(`[data-action="${print ? 'counter-print' : 'counter-save'}"]`);
  if (button) button.disabled = true;
  try {
    const today = isoToday();
    if (counterCustomer === walkInCustomerId) await ensureWalkInCustomer(supabaseClient, profile, data.customers);
    const total = counterBill().total;
    const invoiceId = await createSalesDocument(supabaseClient, { type: 'Invoice', customerId: counterCustomer, date: today, due: today, items: counterCart.map(line => ({ ...line, section: '' })), gst: counterGst });
    if (invoiceId && counterMethod !== 'Credit') await recordPayment(supabaseClient, { id: newId('PAY'), documentId: invoiceId, amount: total, date: today, method: counterMethod, note: t('Paid at the counter'), settles: true });
    data = await loadWorkspace(supabaseClient, profile);
    counterCart = []; counterGiven = ''; counterSearch = ''; counterCustomer = walkInCustomerId; counterMethod = 'Cash';
    renderCounter();
    toast(t('Bill {id} saved', { id: invoiceId || '' }));
    if (print && invoiceId) printDocument(String(invoiceId));
  } catch (error) {
    if (button) button.disabled = false;
    toast(errorMessage(error, t('Save failed. Try again.')));
  }
}
// Trips (travels, tours and cabs): today's trips to start and vehicles due back, every trip by
// month, vehicles with the dates their papers run out, drivers with their licence and bata, and
// tour packages. Finishing a trip bills it (per km, per day, fixed fare or per person) with the
// driver bata and tolls as a GST invoice. Owner only.
const travelTabs = [msg('Today'), msg('Trips'), msg('Vehicles'), msg('Drivers'), msg('Tour packages')];
const isTravelBusiness = () => (organization?.business_types || []).some(type => travelTrades.includes(type));
const tripStatusClass = { Booked: 'scheduled', 'On trip': 'pending', Completed: 'paid', Cancelled: 'cancelled' };
function vehicleName(id) { return id ? (data.vehicles || []).find(item => item.id === id)?.name || t('Removed vehicle') : '—'; }
function driverName(id) { return id ? (data.drivers || []).find(item => item.id === id)?.name || t('Removed driver') : '—'; }
function tripRoute(trip) { return `${esc(trip.pickup || '—')} → ${esc(trip.destination || '—')}`; }
function tripWhen(trip) { const days = tripDays(trip.start, trip.end); return days > 1 ? `${shortDate(trip.start)} – ${shortDate(trip.end)} · ${esc(t('{days} days', { days }))}` : shortDate(trip.start); }
const serviceProducts = unit => data.products.filter(item => item.category === 'Services').sort((a, b) => Number(b.unit === unit) - Number(a.unit === unit) || a.name.localeCompare(b.name));
function renderTravel() {
  const vehicles = data.vehicles || [];
  const drivers = data.drivers || [];
  const packages = data.tourPackages || [];
  const trips = data.trips || [];
  const today = isoToday();
  const tabs = `<div class="tabs">${travelTabs.map(tab => `<button class="tab ${travelTab === tab ? 'active' : ''}" data-travel-tab="${tab}">${t(tab)}</button>`).join('')}</div>`;
  const head = pageHead(t('Travels, tours & cabs'), t('Trips'), t('Trip bookings, vehicles and drivers, tour packages and papers due.'), `<div class="head-actions"><button class="button" data-action="new-trip">${icons.plus} ${t('New trip')}</button></div>`);
  const tripRow = (trip, action = '') => `<tr><td><strong>${esc(customer(trip.customerId).name)}</strong><div class="muted-cell">${esc(customer(trip.customerId).phone)} · ${esc(t('{count} passengers', { count: trip.passengers }))}</div></td><td>${tripWhen(trip)}<div class="muted-cell">${tripRoute(trip)}</div></td><td>${esc(vehicleName(trip.vehicleId))}<div class="muted-cell">${esc(driverName(trip.driverId))}</div></td><td><span class="status ${tripStatusClass[trip.status] || ''}">${t(trip.status)}</span>${trip.invoiceId ? `<div class="muted-cell">${esc(trip.invoiceId)}</div>` : ''}</td><td><div class="reminder-actions">${action}<button class="button secondary small-button" data-edit-trip="${esc(trip.id)}">${t('Edit')}</button></div></td></tr>`;
  const list = (title, items, action = () => '') => `<section class="panel table-panel"><div class="panel-head"><div class="panel-title">${title} (${items.length})</div></div>${items.length ? `<div class="table-scroll"><table><tbody>${items.map(trip => tripRow(trip, action(trip))).join('')}</tbody></table></div>` : `<div class="empty">${t('None')}</div>`}</section>`;
  const papers = until => until ? `<span class="status ${until < today ? 'overdue' : until <= addDays(today, 30) ? 'scheduled' : 'paid'}">${shortDate(until)}</span>` : '—';
  if (travelTab === 'Vehicles') {
    page.innerHTML = `${head}<section class="panel table-panel">${tabs}<div class="week-bar"><button class="button secondary small-button" data-action="new-vehicle">${icons.plus} ${t('Add vehicle')}</button><span class="muted-cell">${t('Enter the date each paper runs out. Papers due within 30 days show on Today.')}</span></div>${vehicles.length ? `<div class="table-scroll"><table><thead><tr><th>${t('Vehicle')}</th><th>${t('Billed as')}</th>${vehiclePapers.map(([, label]) => `<th>${t(label)}</th>`).join('')}<th>${t('Status')}</th><th></th></tr></thead><tbody>${sortedVehicles(vehicles).map(vehicle => `<tr><td><strong>${esc(vehicle.name)}</strong><div class="muted-cell">${esc([vehicle.regNumber, t(vehicle.kind), t('{seats} seats', { seats: vehicle.seats })].filter(Boolean).join(' · '))}</div></td><td>${esc(product(vehicle.productId).name)}<div class="muted-cell">${money(vehicle.rate)}</div></td>${vehiclePapers.map(([key]) => `<td>${papers(vehicle[key])}</td>`).join('')}<td><select class="filter-select" data-vehicle-status="${esc(vehicle.id)}" aria-label="${esc(t('Status of {vehicle}', { vehicle: vehicle.name }))}">${vehicleStatuses.map(status => `<option value="${status}" ${vehicle.status === status ? 'selected' : ''}>${t(status)}</option>`).join('')}</select></td><td><button class="button secondary small-button" data-edit-vehicle="${esc(vehicle.id)}">${t('Edit')}</button></td></tr>`).join('')}</tbody></table></div>` : `<div class="empty">${t('Add your cars, tempo travellers and buses with the rate per km.')}</div>`}</section>`;
    return;
  }
  if (travelTab === 'Drivers') {
    page.innerHTML = `${head}<section class="panel table-panel">${tabs}<div class="week-bar"><button class="button secondary small-button" data-action="new-driver">${icons.plus} ${t('Add driver')}</button></div>${drivers.length ? `<div class="table-scroll"><table><thead><tr><th>${t('Driver')}</th><th>${t('Driving licence')}</th><th>${t('Valid till')}</th><th>${t('Bata per day')}</th><th>${t('Status')}</th><th></th></tr></thead><tbody>${drivers.map(driver => `<tr><td><strong>${esc(driver.name)}</strong><div class="muted-cell">${esc(driver.phone)}</div></td><td>${esc(driver.licenceNumber || '—')}</td><td>${papers(driver.licenceUntil)}</td><td>${money(driver.bata)}</td><td><span class="status ${driver.active ? 'paid' : 'cancelled'}">${t(driver.active ? 'Active' : 'Inactive')}</span></td><td><button class="button secondary small-button" data-edit-driver="${esc(driver.id)}">${t('Edit')}</button></td></tr>`).join('')}</tbody></table></div>` : `<div class="empty">${t('Add your drivers with their licence and daily bata.')}</div>`}</section>`;
    return;
  }
  if (travelTab === 'Tour packages') {
    page.innerHTML = `${head}<section class="panel table-panel">${tabs}<div class="week-bar"><button class="button secondary small-button" data-action="new-package">${icons.plus} ${t('Add tour package')}</button></div>${packages.length ? `<div class="table-scroll"><table><thead><tr><th>${t('Tour package')}</th><th>${t('Days')}</th><th>${t('Price per person')}</th><th>${t('Places')}</th><th></th></tr></thead><tbody>${packages.map(item => `<tr><td><strong>${esc(item.name)}</strong>${item.active ? '' : ` <span class="status cancelled">${t('Inactive')}</span>`}<div class="muted-cell">${esc(item.includes)}</div></td><td>${item.days}</td><td>${money(item.price)}</td><td>${esc(item.places || '—')}</td><td><div class="reminder-actions">${item.active ? `<button class="button small-button" data-book-package="${esc(item.id)}">${t('Book')}</button>` : ''}<button class="button secondary small-button" data-edit-package="${esc(item.id)}">${t('Edit')}</button></div></td></tr>`).join('')}</tbody></table></div>` : `<div class="empty">${t('Add tour packages with the places covered and the price per person.')}</div>`}</section>`;
    return;
  }
  if (travelTab === 'Trips') {
    const month = travelMonth || today.slice(0, 7);
    const rows = tripsInMonth(trips, month);
    page.innerHTML = `${head}<section class="panel table-panel">${tabs}<div class="week-bar"><label>${t('Month')} <input type="month" id="travel-month" value="${esc(month)}"></label><span class="muted-cell">${esc(t('{count} trips', { count: rows.filter(trip => trip.status !== 'Cancelled').length }))}</span></div>${rows.length ? `<div class="table-scroll"><table><thead><tr><th>${t('Customer')}</th><th>${t('Trip')}</th><th>${t('Vehicle / driver')}</th><th>${t('Status')}</th><th></th></tr></thead><tbody>${rows.map(trip => tripRow(trip)).join('')}</tbody></table></div>` : `<div class="empty">${t('No trips this month.')}</div>`}</section>`;
    return;
  }
  const board = travelBoard(vehicles, trips, today);
  const alerts = paperAlerts(vehicles, drivers, today);
  page.innerHTML = `${head}<section class="panel table-panel">${tabs}</section><section class="metrics">${metric(t('Vehicles free today'), `${board.free.length}/${vehicles.length}`, board.free.map(item => item.name).join(', ') || t('None'), icons.calendar)}${metric(t('On the road'), String(board.onTrip.length), t('Trips started'), icons.person)}${metric(t('To start'), String(board.toStart.length), t('Trips booked for today'), icons.calendar)}${metric(t('Papers due'), String(alerts.length), alerts.length ? t('In the next 30 days or expired') : t('All papers up to date'), icons.invoice)}</section>${list(t('Due back'), board.dueBack, trip => `<button class="button small-button" data-finish-trip="${esc(trip.id)}">${t('Finish & bill')}</button>`)}${list(t('To start'), board.toStart, trip => `<button class="button small-button" data-start-trip="${esc(trip.id)}">${t('Start trip')}</button>`)}${list(t('On the road'), board.onTrip.filter(trip => !board.dueBack.includes(trip)), trip => `<button class="button secondary small-button" data-finish-trip="${esc(trip.id)}">${t('Finish & bill')}</button>`)}${list(t('Coming up'), board.upcoming.slice(0, 20))}${alerts.length ? `<section class="panel table-panel"><div class="panel-head"><div class="panel-title">${t('Papers and licences due')}</div></div><div class="table-scroll"><table><tbody>${alerts.map(item => `<tr><td><strong>${esc(item.name)}</strong></td><td>${t(item.paper)}</td><td><span class="status ${item.expired ? 'overdue' : 'scheduled'}">${esc(item.expired ? t('Expired {date}', { date: shortDate(item.until) }) : t('Due {date}', { date: shortDate(item.until) }))}</span></td></tr>`).join('')}</tbody></table></div></section>` : ''}`;
}
function openVehicleForm(vehicle = null) {
  if (planBlocked()) return;
  const tariffs = serviceProducts('Km');
  if (!tariffs.length) { toast(t('Add a per km product first, for example "Outstation trip - sedan (per km)" from the ready-made list.')); return; }
  const item = vehicle || { name: '', regNumber: '', kind: 'Sedan', seats: 4, productId: tariffs[0].id, rate: price(tariffs[0]), status: 'Available', insuranceUntil: '', permitUntil: '', fitnessUntil: '', pollutionUntil: '', note: '', order: (data.vehicles || []).length + 1 };
  const used = vehicle && (data.trips || []).some(trip => trip.vehicleId === vehicle.id);
  showModal(vehicle ? t('Edit vehicle') : t('Add vehicle'), t('Km trips are billed with the vehicle’s product at its rate per km.'), `<div class="form-grid"><div class="field"><label for="vehicle-name">${t('Vehicle name *')}</label><input id="vehicle-name" name="name" required maxlength="60" value="${esc(item.name)}" placeholder="${esc(t('e.g. Innova white'))}"></div><div class="field"><label for="vehicle-reg">${t('Registration number')}</label><input id="vehicle-reg" name="regNumber" maxlength="20" value="${esc(item.regNumber)}" placeholder="AP 03 AB 1234"></div><div class="field"><label for="vehicle-kind">${t('Type')}</label><select id="vehicle-kind" name="kind">${vehicleKinds.map(kind => `<option value="${kind}" ${item.kind === kind ? 'selected' : ''}>${t(kind)}</option>`).join('')}</select></div><div class="field"><label for="vehicle-seats">${t('Seats')}</label><input id="vehicle-seats" name="seats" type="number" min="1" max="80" step="1" value="${esc(String(item.seats))}"></div><div class="field"><label for="vehicle-product">${t('Billed as *')}</label><select id="vehicle-product" name="productId">${tariffs.map(entry => `<option value="${esc(entry.id)}" data-price="${price(entry)}" ${entry.id === item.productId ? 'selected' : ''}>${esc(entry.name)}</option>`).join('')}</select></div><div class="field"><label for="vehicle-rate">${t('Rate per km (₹) *')}</label><input id="vehicle-rate" name="rate" type="number" min="0" step="any" required value="${esc(String(item.rate))}"></div>${vehiclePapers.map(([key, label]) => `<div class="field"><label for="vehicle-${key}">${esc(t('{paper} valid till', { paper: t(label) }))}</label><input id="vehicle-${key}" name="${key}" type="date" value="${esc(item[key] || '')}"></div>`).join('')}<div class="field"><label for="vehicle-status">${t('Status')}</label><select id="vehicle-status" name="status">${vehicleStatuses.map(status => `<option value="${status}" ${item.status === status ? 'selected' : ''}>${t(status)}</option>`).join('')}</select></div><div class="field"><label for="vehicle-order">${t('Order')}</label><input id="vehicle-order" name="order" type="number" step="1" value="${esc(String(item.order))}"></div><div class="field full"><label for="vehicle-note">${t('Note')}</label><input id="vehicle-note" name="note" maxlength="200" value="${esc(item.note)}" placeholder="${esc(t('e.g. AC, carrier on top'))}"></div>${vehicle && !used ? `<div class="field full"><button class="button secondary danger-text" type="button" data-delete-vehicle="${esc(vehicle.id)}">${t('Delete vehicle')}</button></div>` : ''}</div>`, t('Save vehicle'), async values => {
    const name = String(values.get('name') || '').trim();
    if (!name) throw new Error(t('Enter the vehicle name.'));
    await save('vehicles', [{ id: vehicle?.id || newId('VH'), name, regNumber: String(values.get('regNumber') || ''), kind: String(values.get('kind')), seats: Number(values.get('seats')) || 1, productId: String(values.get('productId')), rate: Number(values.get('rate')) || 0, status: String(values.get('status')), insuranceUntil: String(values.get('insuranceUntil') || ''), permitUntil: String(values.get('permitUntil') || ''), fitnessUntil: String(values.get('fitnessUntil') || ''), pollutionUntil: String(values.get('pollutionUntil') || ''), note: String(values.get('note') || ''), order: Number(values.get('order')) || 0 }]);
    data = await loadWorkspace(supabaseClient, profile);
    closeModal(); render(); toast(t('Vehicle saved'));
  });
  const modal = document.getElementById('modal-root');
  if (!vehicle) modal.querySelector('#vehicle-product').addEventListener('change', event => { modal.querySelector('#vehicle-rate').value = event.target.selectedOptions[0].dataset.price || '0'; });
}
function openDriverForm(driver = null) {
  if (planBlocked()) return;
  const item = driver || { name: '', phone: '', licenceNumber: '', licenceUntil: '', bata: 0, active: true, note: '' };
  const used = driver && (data.trips || []).some(trip => trip.driverId === driver.id);
  showModal(driver ? t('Edit driver') : t('Add driver'), t('The bata per day is added to the trip bill for each day of the trip.'), `<div class="form-grid"><div class="field"><label for="driver-name">${t('Driver name *')}</label><input id="driver-name" name="name" required maxlength="120" value="${esc(item.name)}"></div><div class="field"><label for="driver-phone">${t('Phone number')}</label><input id="driver-phone" name="phone" type="tel" inputmode="tel" maxlength="18" value="${esc(item.phone)}"></div><div class="field"><label for="driver-licence">${t('Driving licence number')}</label><input id="driver-licence" name="licenceNumber" maxlength="30" autocomplete="off" value="${esc(item.licenceNumber)}"></div><div class="field"><label for="driver-until">${t('Licence valid till')}</label><input id="driver-until" name="licenceUntil" type="date" value="${esc(item.licenceUntil)}"></div><div class="field"><label for="driver-bata">${t('Bata per day (₹)')}</label><input id="driver-bata" name="bata" type="number" min="0" step="any" value="${esc(String(item.bata || ''))}"></div><div class="field"><label class="price-toggle"><input type="checkbox" name="active" ${item.active ? 'checked' : ''}> ${t('Active')}</label></div><div class="field full"><label for="driver-note">${t('Note')}</label><input id="driver-note" name="note" maxlength="200" value="${esc(item.note)}"></div>${driver && !used ? `<div class="field full"><button class="button secondary danger-text" type="button" data-delete-driver="${esc(driver.id)}">${t('Delete driver')}</button></div>` : ''}</div>`, t('Save driver'), async values => {
    const name = String(values.get('name') || '').trim();
    if (!name) throw new Error(t('Enter the driver’s name.'));
    const rawPhone = String(values.get('phone') || '').trim();
    const phone = rawPhone ? validPhone(rawPhone) : '';
    if (rawPhone && !phone) throw new Error(t('Enter a valid mobile number and country code.'));
    await save('drivers', [{ id: driver?.id || newId('DR'), name, phone, licenceNumber: String(values.get('licenceNumber') || ''), licenceUntil: String(values.get('licenceUntil') || ''), bata: Number(values.get('bata')) || 0, active: values.has('active'), note: String(values.get('note') || '') }]);
    data = await loadWorkspace(supabaseClient, profile);
    closeModal(); render(); toast(t('Driver saved'));
  });
}
function openPackageForm(item = null) {
  if (planBlocked()) return;
  const tariffs = serviceProducts('Person');
  if (!tariffs.length) { toast(t('Add a tour product first, for example "Tour package (per person)" from the ready-made list.')); return; }
  const value = item || { name: '', productId: tariffs[0].id, price: price(tariffs[0]), days: 1, places: '', includes: '', active: true };
  const used = item && (data.trips || []).some(trip => trip.packageId === item.id);
  showModal(item ? t('Edit tour package') : t('Add tour package'), t('Booking a package bills the price for each person.'), `<div class="form-grid"><div class="field full"><label for="package-name">${t('Package name *')}</label><input id="package-name" name="name" required maxlength="120" value="${esc(value.name)}" placeholder="${esc(t('e.g. Tirumala darshan 1 day'))}"></div><div class="field"><label for="package-product">${t('Billed as *')}</label><select id="package-product" name="productId">${tariffs.map(entry => `<option value="${esc(entry.id)}" data-price="${price(entry)}" ${entry.id === value.productId ? 'selected' : ''}>${esc(entry.name)}</option>`).join('')}</select></div><div class="field"><label for="package-price">${t('Price per person (₹) *')}</label><input id="package-price" name="price" type="number" min="0" step="any" required value="${esc(String(value.price))}"></div><div class="field"><label for="package-days">${t('Days')}</label><input id="package-days" name="days" type="number" min="1" max="60" step="1" value="${esc(String(value.days))}"></div><div class="field"><label class="price-toggle"><input type="checkbox" name="active" ${value.active ? 'checked' : ''}> ${t('Active')}</label></div><div class="field full"><label for="package-places">${t('Places covered')}</label><textarea id="package-places" name="places" maxlength="500" rows="2">${esc(value.places)}</textarea></div><div class="field full"><label for="package-includes">${t('Includes')}</label><textarea id="package-includes" name="includes" maxlength="500" rows="2" placeholder="${esc(t('e.g. AC vehicle, breakfast, guide'))}">${esc(value.includes)}</textarea></div>${item && !used ? `<div class="field full"><button class="button secondary danger-text" type="button" data-delete-package="${esc(item.id)}">${t('Delete tour package')}</button></div>` : ''}</div>`, t('Save tour package'), async values => {
    const name = String(values.get('name') || '').trim();
    if (!name) throw new Error(t('Enter the package name.'));
    await save('packages', [{ id: item?.id || newId('TP'), name, productId: String(values.get('productId')), price: Number(values.get('price')) || 0, days: Number(values.get('days')) || 1, places: String(values.get('places') || ''), includes: String(values.get('includes') || ''), active: values.has('active') }]);
    data = await loadWorkspace(supabaseClient, profile);
    closeModal(); render(); toast(t('Tour package saved'));
  });
  const modal = document.getElementById('modal-root');
  if (!item) modal.querySelector('#package-product').addEventListener('change', event => { modal.querySelector('#package-price').value = event.target.selectedOptions[0].dataset.price || '0'; });
}
async function removeTravelRecord(table, id, question, done) {
  if (planBlocked() || !confirm(question)) return;
  try { await deleteLabourRecord(supabaseClient, profile.organization_id, table, id); data = await loadWorkspace(supabaseClient, profile); closeModal(); render(); toast(done); }
  catch (error) { toast(errorMessage(error, t('Save failed. Try again.'))); }
}
async function setVehicleStatus(id, status, select) {
  const vehicle = (data.vehicles || []).find(item => item.id === id);
  if (!vehicle) return;
  if (planBlocked()) { if (select) select.value = vehicle.status; return; }
  try { await save('vehicles', [{ ...vehicle, status }]); data = await loadWorkspace(supabaseClient, profile); render(); toast(t('{vehicle} marked {status}', { vehicle: vehicle.name, status: t(status).toLowerCase() })); }
  catch (error) { if (select) select.value = vehicle.status; toast(errorMessage(error, t('Save failed. Try again.'))); }
}
function openTripForm(trip = null, preset = {}) {
  if (planBlocked()) return;
  const today = isoToday();
  const vehicles = sortedVehicles(data.vehicles || []);
  const drivers = (data.drivers || []).filter(item => item.active || item.id === trip?.driverId);
  const packages = (data.tourPackages || []).filter(item => item.active || item.id === trip?.packageId);
  const chosenPackage = packages.find(item => item.id === preset.packageId);
  const firstVehicle = vehicles.find(item => item.status === 'Available') || vehicles[0];
  const services = serviceProducts(chosenPackage ? 'Person' : 'Km');
  if (!services.length) { toast(t('Add a per km product first, for example "Outstation trip - sedan (per km)" from the ready-made list.')); return; }
  const item = trip || (chosenPackage
    ? { customerId: '', billing: 'Per person', productId: chosenPackage.productId, vehicleId: '', driverId: '', packageId: chosenPackage.id, start: today, end: addDays(today, chosenPackage.days - 1), pickup: '', destination: chosenPackage.name, passengers: 2, rate: chosenPackage.price, minKm: 0, advance: 0, note: '' }
    : { customerId: '', billing: 'Per km', productId: firstVehicle?.productId || services[0].id, vehicleId: firstVehicle?.id || '', driverId: '', packageId: '', start: today, end: today, pickup: '', destination: '', passengers: 1, rate: firstVehicle?.rate ?? price(services[0]), minKm: 0, advance: 0, note: '' });
  const closed = trip && (trip.status === 'Completed' || trip.status === 'Cancelled');
  const people = data.customers.filter(entry => entry.id !== walkInCustomerId);
  const customerField = trip ? `<div class="field full"><label>${t('Customer')}</label><input value="${esc(`${customer(trip.customerId).name} · ${customer(trip.customerId).phone}`)}" disabled></div>` : `<div class="field full"><label for="trip-customer">${t('Customer *')}</label><select id="trip-customer" name="customerId"><option value="">${t('New customer (enter below)')}</option>${people.map(entry => `<option value="${esc(entry.id)}">${esc(entry.name)} · ${esc(entry.phone)}</option>`).join('')}</select></div><div class="field new-guest"><label for="trip-name">${t('Customer name')}</label><input id="trip-name" name="customerName" maxlength="160"></div><div class="field new-guest"><label for="trip-phone">${t('Phone number')}</label><input id="trip-phone" name="customerPhone" type="tel" inputmode="tel" maxlength="18"></div>`;
  const option = (value, label, selected, extra = '') => `<option value="${esc(value)}" ${selected ? 'selected' : ''} ${extra}>${esc(label)}</option>`;
  const actions = trip && !closed ? `<div class="field full reminder-actions">${trip.status === 'Booked' ? `<button class="button secondary" type="button" data-start-trip="${esc(trip.id)}">${t('Start trip')}</button>` : `<button class="button secondary" type="button" data-finish-trip="${esc(trip.id)}">${t('Finish & bill')}</button>`}${trip.status === 'Booked' ? `<button class="button secondary danger-text" type="button" data-cancel-trip="${esc(trip.id)}">${t('Cancel trip')}</button>` : ''}</div>` : '';
  showModal(trip ? t('Trip') : t('New trip'), trip ? t(trip.status) : t('Book a cab, a tour or a vehicle on hire. Start it when it leaves.'), `<div class="form-grid">${customerField}<div class="field"><label for="trip-billing">${t('Charge')}</label><select id="trip-billing" name="billing">${billingModes.map(mode => option(mode, t(mode), item.billing === mode)).join('')}</select></div><div class="field" data-for-billing="Per person"><label for="trip-package">${t('Tour package')}</label><select id="trip-package" name="packageId"><option value="">—</option>${packages.map(entry => option(entry.id, `${entry.name} · ${money(entry.price)}`, entry.id === item.packageId, `data-product="${esc(entry.productId)}" data-price="${entry.price}" data-days="${entry.days}"`)).join('')}</select></div><div class="field"><label for="trip-product">${t('Billed as *')}</label><select id="trip-product" name="productId">${data.products.filter(entry => entry.category === 'Services').map(entry => option(entry.id, entry.name, entry.id === item.productId, `data-price="${price(entry)}"`)).join('')}</select></div><div class="field"><label for="trip-rate">${t('Rate (₹) *')}</label><input id="trip-rate" name="rate" type="number" min="0" step="any" required value="${esc(String(item.rate))}"><small>${t('Per km, per day, the whole fare or per person.')}</small></div><div class="field" data-for-billing="Per km"><label for="trip-min">${t('Minimum km a day')}</label><input id="trip-min" name="minKm" type="number" min="0" max="2000" step="1" value="${esc(String(item.minKm || ''))}" placeholder="${esc(t('e.g. 250 for outstation'))}"></div><div class="field"><label for="trip-vehicle">${t('Vehicle')}</label><select id="trip-vehicle" name="vehicleId"><option value="">—</option>${vehicles.map(entry => option(entry.id, `${entry.name}${entry.regNumber ? ` · ${entry.regNumber}` : ''}${entry.status === 'Maintenance' ? ` · ${t('Maintenance')}` : ''}`, entry.id === item.vehicleId, `data-product="${esc(entry.productId)}" data-price="${entry.rate}"`)).join('')}</select></div><div class="field"><label for="trip-driver">${t('Driver')}</label><select id="trip-driver" name="driverId"><option value="">—</option>${drivers.map(entry => option(entry.id, entry.name, entry.id === item.driverId)).join('')}</select></div><div class="field"><label for="trip-start">${t('Start date *')}</label><input id="trip-start" name="start" type="date" required value="${esc(item.start)}"></div><div class="field"><label for="trip-end">${t('End date *')}</label><input id="trip-end" name="end" type="date" required value="${esc(item.end)}"></div><div class="field"><label for="trip-pickup">${t('Pickup')}</label><input id="trip-pickup" name="pickup" maxlength="200" value="${esc(item.pickup)}"></div><div class="field"><label for="trip-destination">${t('Destination')}</label><input id="trip-destination" name="destination" maxlength="200" value="${esc(item.destination)}"></div><div class="field"><label for="trip-passengers">${t('Passengers')}</label><input id="trip-passengers" name="passengers" type="number" min="1" max="500" step="1" value="${esc(String(item.passengers))}"></div><div class="field"><label for="trip-advance">${t('Advance paid (₹)')}</label><input id="trip-advance" name="advance" type="number" min="0" step="any" value="${esc(String(item.advance || ''))}"></div><div class="field full"><label for="trip-note">${t('Note')}</label><input id="trip-note" name="note" maxlength="200" value="${esc(item.note || '')}"></div>${actions}${trip?.invoiceId ? `<div class="field full"><small>${esc(t('Billed on invoice {id}', { id: trip.invoiceId }))}</small></div>` : ''}</div>`, t('Save trip'), async values => {
    const start = String(values.get('start'));
    const end = String(values.get('end'));
    if (!start || !end || end < start) throw new Error(t('The end date cannot be before the start date.'));
    const vehicleId = String(values.get('vehicleId') || '');
    const driverId = String(values.get('driverId') || '');
    if (!closed) {
      const clash = tripClashes(data.trips || [], { vehicleId, driverId, start, end }, trip?.id);
      if (clash.vehicle.length) throw new Error(t('{vehicle} is already on another trip on these days.', { vehicle: vehicleName(vehicleId) }));
      if (clash.driver.length) throw new Error(t('{driver} is already on another trip on these days.', { driver: driverName(driverId) }));
    }
    let customerId = trip?.customerId || String(values.get('customerId') || '');
    if (!customerId) {
      const name = String(values.get('customerName') || '').trim();
      const phone = validPhone(String(values.get('customerPhone') || ''));
      if (!name) throw new Error(t('Choose a customer or enter the new customer’s name.'));
      if (!phone) throw new Error(t('Enter a valid mobile number and country code.'));
      customerId = newId('C');
      const person = { id: customerId, name, phone, email: '', address: '', type: 'Residential', installed: '', purifier: '', notes: '', gstin: '', state: '' };
      await save('customers', [person]);
      data.customers.unshift(person);
    }
    const billing = String(values.get('billing'));
    await save('trips', [{ ...(trip || { startKm: null, endKm: null, tolls: 0, startedAt: '', endedAt: '', invoiceId: '' }), id: trip?.id || newId('TR'), customerId, billing, productId: String(values.get('productId')), vehicleId, driverId, packageId: billing === 'Per person' ? String(values.get('packageId') || '') : '', start, end, pickup: String(values.get('pickup') || ''), destination: String(values.get('destination') || ''), passengers: Number(values.get('passengers')) || 1, status: trip?.status || 'Booked', rate: Number(values.get('rate')) || 0, minKm: billing === 'Per km' ? Number(values.get('minKm')) || 0 : 0, advance: Number(values.get('advance')) || 0, note: String(values.get('note') || '') }]);
    data = await loadWorkspace(supabaseClient, profile);
    closeModal(); render(); toast(t('Trip saved'));
  });
  const modal = document.getElementById('modal-root');
  const field = selector => modal.querySelector(selector);
  const showFor = () => modal.querySelectorAll('[data-for-billing]').forEach(element => { element.hidden = element.dataset.forBilling !== field('#trip-billing').value; });
  field('#trip-billing').addEventListener('change', showFor);
  showFor();
  field('#trip-vehicle').addEventListener('change', event => {
    const chosen = event.target.selectedOptions[0];
    if (field('#trip-billing').value !== 'Per km' || !chosen.dataset.product) return;
    field('#trip-product').value = chosen.dataset.product;
    field('#trip-rate').value = chosen.dataset.price || '0';
  });
  field('#trip-package').addEventListener('change', event => {
    const chosen = event.target.selectedOptions[0];
    if (!chosen.dataset.product) return;
    field('#trip-product').value = chosen.dataset.product;
    field('#trip-rate').value = chosen.dataset.price || '0';
    field('#trip-end').value = addDays(field('#trip-start').value, Number(chosen.dataset.days || 1) - 1);
    field('#trip-destination').value ||= chosen.textContent.split(' · ')[0];
  });
  field('#trip-product').addEventListener('change', event => { field('#trip-rate').value = event.target.selectedOptions[0].dataset.price || '0'; });
  field('#trip-start').addEventListener('change', event => { if (field('#trip-end').value < event.target.value) field('#trip-end').value = event.target.value; });
  const customerSelect = field('#trip-customer');
  if (customerSelect) {
    const toggle = () => modal.querySelectorAll('.new-guest').forEach(element => { element.hidden = Boolean(customerSelect.value); });
    customerSelect.addEventListener('change', toggle);
    toggle();
  }
}
function openStartTrip(id) {
  const trip = (data.trips || []).find(item => item.id === id);
  if (!trip || planBlocked()) return;
  showModal(t('Start trip'), `${customer(trip.customerId).name} · ${vehicleName(trip.vehicleId)} · ${driverName(trip.driverId)}`, `<div class="form-grid"><div class="field"><label for="start-km">${t('Start km (meter reading)')}</label><input id="start-km" name="startKm" type="number" min="0" step="1" value="${esc(String(trip.startKm ?? ''))}"></div></div>`, t('Start trip'), async values => {
    const raw = String(values.get('startKm') || '').trim();
    if (trip.billing === 'Per km' && !raw) throw new Error(t('Enter the meter reading when the vehicle leaves.'));
    await save('trips', [{ ...trip, status: 'On trip', startKm: raw ? Number(raw) : null, startedAt: new Date().toISOString() }]);
    data = await loadWorkspace(supabaseClient, profile);
    closeModal(); render(); toast(t('Trip started'));
  });
}
async function cancelTrip(id) {
  const trip = (data.trips || []).find(item => item.id === id);
  if (!trip || planBlocked() || !confirm(t('Cancel this trip? The vehicle and driver become free for these days.'))) return;
  try { await save('trips', [{ ...trip, status: 'Cancelled' }]); data = await loadWorkspace(supabaseClient, profile); closeModal(); render(); toast(t('Trip cancelled')); }
  catch (error) { toast(errorMessage(error, t('Save failed. Try again.'))); }
}
function openFinishTrip(id) {
  const trip = (data.trips || []).find(item => item.id === id);
  if (!trip || planBlocked()) return;
  const today = isoToday();
  const driver = (data.drivers || []).find(item => item.id === trip.driverId);
  const services = data.products.filter(item => item.category === 'Services');
  const bataProduct = services.find(item => /bata/i.test(item.name));
  const tollProduct = services.find(item => /toll/i.test(item.name));
  const productSelect = (name, chosen) => `<select id="finish-${name}" name="${name}"><option value="">—</option>${services.map(item => `<option value="${esc(item.id)}" ${item.id === chosen ? 'selected' : ''}>${esc(item.name)}</option>`).join('')}</select>`;
  const extras = data.products.filter(item => item.id !== trip.productId);
  const extraRow = index => `<div class="field"><label for="extra-${index}">${t('Extra charge')}</label><select id="extra-${index}" name="extra-${index}"><option value="">—</option>${extras.map(item => `<option value="${esc(item.id)}">${esc(item.name)} · ${money(price(item))}</option>`).join('')}</select></div><div class="field"><label for="extra-qty-${index}">${t('Qty')}</label><input id="extra-qty-${index}" name="extra-qty-${index}" type="number" min="0" step="any" value="1"></div>`;
  const km = trip.billing === 'Per km';
  const ending = today >= trip.start ? today : trip.end;
  showModal(t('Finish & bill'), `${customer(trip.customerId).name} · ${product(trip.productId).name} · ${money(trip.rate)} ${t(trip.billing).toLowerCase()}`, `<div class="form-grid"><div class="field"><label for="finish-end">${t('End date')}</label><input id="finish-end" name="end" type="date" min="${esc(trip.start)}" value="${esc(ending)}"></div>${km ? `<div class="field"><label for="finish-start-km">${t('Start km')}</label><input id="finish-start-km" name="startKm" type="number" min="0" step="1" value="${esc(String(trip.startKm ?? ''))}"></div><div class="field"><label for="finish-end-km">${t('End km')}</label><input id="finish-end-km" name="endKm" type="number" min="0" step="1" value="${esc(String(trip.endKm ?? ''))}"><small>${trip.minKm ? esc(t('At least {km} km a day is billed.', { km: trip.minKm })) : ''}</small></div>` : ''}<div class="field"><label for="finish-bata">${t('Driver bata per day (₹)')}</label><input id="finish-bata" name="bata" type="number" min="0" step="any" value="${esc(String(driver?.bata || ''))}"></div><div class="field"><label for="finish-bataProduct">${t('Bata billed as')}</label>${productSelect('bataProduct', bataProduct?.id)}</div><div class="field"><label for="finish-tolls">${t('Tolls and parking (₹)')}</label><input id="finish-tolls" name="tolls" type="number" min="0" step="any" value="${esc(String(trip.tolls || ''))}"></div><div class="field"><label for="finish-tollProduct">${t('Tolls billed as')}</label>${productSelect('tollProduct', tollProduct?.id)}</div>${[0, 1].map(extraRow).join('')}<div class="field"><label for="finish-method">${t('Advance paid by')}</label><select id="finish-method" name="method">${paymentMethods.map(method => `<option value="${method}">${t(method)}</option>`).join('')}</select><small>${trip.advance ? esc(t('The advance of {amount} is recorded as a payment on the invoice.', { amount: money(trip.advance) })) : esc(t('No advance was paid.'))}</small></div><div class="field"><label class="price-toggle"><input type="checkbox" name="gst" ${organization?.gstin ? 'checked' : 'disabled'}> ${t('Apply GST at each product’s rate')}</label></div></div>`, t('Make invoice'), async values => {
    const end = String(values.get('end'));
    if (!end || end < trip.start) throw new Error(t('The end date cannot be before the start date.'));
    const number = key => { const raw = String(values.get(key) ?? '').trim(); return raw === '' ? null : Number(raw); };
    const done = { ...trip, end, startKm: km ? number('startKm') : trip.startKm, endKm: km ? number('endKm') : trip.endKm, tolls: Number(values.get('tolls')) || 0 };
    if (km && (done.startKm === null || done.endKm === null) && !done.minKm) throw new Error(t('Enter the start and end km.'));
    if (km && done.startKm !== null && done.endKm !== null && done.endKm < done.startKm) throw new Error(t('The end km cannot be less than the start km.'));
    const bata = Number(values.get('bata')) || 0;
    const bataProductId = String(values.get('bataProduct') || '');
    const tollProductId = String(values.get('tollProduct') || '');
    if (bata > 0 && !bataProductId) throw new Error(t('Choose the product the driver bata is billed as.'));
    if (done.tolls > 0 && !tollProductId) throw new Error(t('Choose the product the tolls are billed as.'));
    const chosen = [0, 1].map(index => ({ productId: String(values.get(`extra-${index}`) || ''), qty: Number(values.get(`extra-qty-${index}`)) || 0 })).filter(item => item.productId).map(item => ({ ...item, price: price(product(item.productId)) }));
    const items = tripBill(done, { bataProductId, bata, tollProductId, extras: chosen });
    const gst = values.has('gst');
    const invoiceId = await createSalesDocument(supabaseClient, { type: 'Invoice', customerId: trip.customerId, date: today, due: today, items, gst });
    if (trip.advance > 0 && invoiceId) {
      const total = taxBreakup(items.map(item => ({ ...item, gst: product(item.productId).gst })), { gstEnabled: gst }).total;
      await recordPayment(supabaseClient, { id: newId('PAY'), documentId: invoiceId, amount: Math.min(trip.advance, total), date: today, method: String(values.get('method')), note: t('Advance for the trip'), settles: trip.advance >= total - 0.5 });
    }
    await save('trips', [{ ...done, status: 'Completed', endedAt: new Date().toISOString(), invoiceId: String(invoiceId || '') }]);
    data = await loadWorkspace(supabaseClient, profile);
    closeModal(); render(); toast(t('Invoice {id} made for the trip.', { id: invoiceId || '' }));
  });
}
// Labour (builders, interior, exterior and painting contractors): who worked each day and at which
// site, the weekly pay sheet, and the workers with their daily wage. Owner only.
const labourTabs = [msg('Attendance'), msg('Pay sheet'), msg('Workers')];
const isLabourBusiness = () => (organization?.business_types || []).some(type => labourTrades.includes(type));
const workerSkills = ['Mason', 'Helper', 'Carpenter', 'Painter', 'Electrician', 'Plumber', 'Bar bender', 'Tile layer', 'Welder', 'Supervisor'];
function renderLabour() {
  const workers = data.workers || [];
  const attendance = data.attendance || [];
  const payments = data.workerPayments || [];
  const tabs = `<div class="tabs">${labourTabs.map(tab => `<button class="tab ${labourTab === tab ? 'active' : ''}" data-labour-tab="${tab}">${t(tab)}</button>`).join('')}</div>`;
  const head = pageHead(t('Site workers'), t('Labour'), t('Daily attendance at each site, advances and the weekly pay sheet.'), `<button class="button" data-action="new-worker">${icons.plus} ${t('Add worker')}</button>`);
  if (!workers.length) { page.innerHTML = `${head}<section class="panel table-panel">${tabs}<div class="empty">${t('Add your masons, helpers and other workers with their daily wage to start.')}</div></section>`; return; }
  if (labourTab === 'Workers') {
    page.innerHTML = `${head}<section class="panel table-panel">${tabs}<div class="table-scroll"><table><thead><tr><th>${t('Worker')}</th><th>${t('Phone')}</th><th>${t('Daily wage')}</th><th>${t('Balance')}</th><th>${t('Status')}</th><th></th></tr></thead><tbody>${workers.map(worker => { const balance = workerBalance(worker.id, attendance, payments).due; return `<tr><td><strong>${esc(worker.name)}</strong><div class="muted-cell">${esc(worker.skill)}</div></td><td>${esc(worker.phone || '—')}</td><td>${money(worker.dailyWage)}</td><td><strong>${money(balance)}</strong>${balance < 0 ? `<div class="muted-cell">${esc(t('advance to work off'))}</div>` : ''}</td><td><span class="status ${worker.active ? 'paid' : 'cancelled'}">${t(worker.active ? 'Active' : 'Inactive')}</span></td><td><div class="reminder-actions"><button class="button secondary small-button" data-worker-pay="${esc(worker.id)}">${t('Pay')}</button><button class="button secondary small-button" data-edit-worker="${esc(worker.id)}">${t('Edit')}</button></div></td></tr>`; }).join('')}</tbody></table></div></section>`;
    return;
  }
  if (labourTab === 'Pay sheet') {
    const from = weekStart(labourWeek || isoToday());
    const to = addDays(from, 6);
    const rows = paySheet(workers, attendance, payments, from, to);
    const sum = key => rows.reduce((total, row) => total + row[key], 0);
    const text = paySheetText(rows, {
      title: t('{business} pay sheet, {from} to {to}', { business: organization?.name || '', from: date(from), to: date(to) }),
      line: row => t('{name}: {days} days, earned {earned}, advances {advances}, paid {paid}, balance {balance}', { name: row.name, days: row.days, earned: money(row.earned), advances: money(row.advances), paid: money(row.paid), balance: money(row.balance) }),
      total: t('Total earned {earned}. Balance to pay {balance}.', { earned: money(sum('earned')), balance: money(rows.reduce((total, row) => total + Math.max(0, row.balance), 0)) })
    });
    page.innerHTML = `${head}<section class="panel table-panel">${tabs}<div class="toolbar delivery-toolbar"><input type="date" class="filter-select" id="labour-week" value="${esc(from)}" aria-label="${esc(t('Week'))}"><span class="role-tag">${esc(t('{from} to {to}', { from: date(from), to: date(to) }))}</span>${rows.length ? `<a class="button secondary small-button" href="https://wa.me/?text=${encodeURIComponent(text)}" target="_blank" rel="noopener">${t('Share on WhatsApp')}</a>` : ''}</div><div class="table-scroll"><table><thead><tr><th>${t('Worker')}</th><th>${t('Days')}</th><th>${t('Earned')}</th><th>${t('Advances')}</th><th>${t('Paid')}</th><th>${t('Balance')}</th><th></th></tr></thead><tbody>${rows.length ? rows.map(row => `<tr><td><strong>${esc(row.name)}</strong></td><td>${row.days}</td><td>${money(row.earned)}</td><td>${money(row.advances)}</td><td>${money(row.paid)}</td><td><strong>${money(row.balance)}</strong></td><td><button class="button secondary small-button" data-worker-pay="${esc(row.workerId)}">${t('Pay')}</button></td></tr>`).join('') + `<tr><td><strong>${t('Total')}</strong></td><td>${sum('days')}</td><td><strong>${money(sum('earned'))}</strong></td><td>${money(sum('advances'))}</td><td>${money(sum('paid'))}</td><td><strong>${money(sum('balance'))}</strong></td><td></td></tr>` : `<tr><td colspan="7" class="empty">${t('No attendance in this week.')}</td></tr>`}</tbody></table></div><p class="panel-note labour-note">${esc(t('Balance is everything earned up to the end of the week minus everything paid. A minus balance is an advance still to be worked off.'))}</p></section>`;
    page.querySelector('#labour-week').addEventListener('change', event => { labourWeek = event.target.value || isoToday(); renderLabour(); });
    return;
  }
  // Attendance: a row per active worker (and anyone marked that day), with the site they were at.
  if (!labourDate) labourDate = isoToday();
  const onDay = attendance.filter(item => item.date === labourDate);
  const shown = workers.filter(worker => worker.active || onDay.some(item => item.workerId === worker.id));
  const lastSite = workerId => attendance.filter(item => item.workerId === workerId && item.customerId && item.date < labourDate).sort((a, b) => b.date.localeCompare(a.date))[0]?.customerId || '';
  const sites = data.customers.filter(item => item.id !== walkInCustomerId);
  page.innerHTML = `${head}<section class="panel table-panel">${tabs}<div class="toolbar delivery-toolbar"><input type="date" class="filter-select" id="labour-date" value="${esc(labourDate)}" max="${isoToday()}" aria-label="${esc(t('Date'))}"><button class="button secondary small-button" type="button" data-action="all-present">${t('Mark all present')}</button></div><div class="table-scroll"><table class="delivery-table"><thead><tr><th>${t('Worker')}</th><th>${t('Attendance')}</th><th>${t('Site')}</th></tr></thead><tbody>${shown.map(worker => { const entry = onDay.find(item => item.workerId === worker.id); const site = entry ? entry.customerId : lastSite(worker.id); return `<tr data-attendance-row="${esc(worker.id)}" data-entry="${esc(entry?.id || '')}"><td><strong>${esc(worker.name)}</strong><div class="muted-cell">${esc([worker.skill, money(entry ? entry.wage : worker.dailyWage)].filter(Boolean).join(' · '))}</div></td><td><select class="filter-select" name="status" aria-label="${esc(t('Attendance for {name}', { name: worker.name }))}"><option value="">—</option>${attendanceStatuses.map(status => `<option value="${status}" ${entry?.status === status ? 'selected' : ''}>${t(status)}</option>`).join('')}</select></td><td><select class="filter-select" name="site" aria-label="${esc(t('Site for {name}', { name: worker.name }))}"><option value="">${t('No site')}</option>${sites.map(item => `<option value="${esc(item.id)}" ${site === item.id ? 'selected' : ''}>${esc(item.name)}</option>`).join('')}</select></td></tr>`; }).join('')}</tbody></table></div><div class="modal-actions delivery-save"><button class="button" data-action="save-attendance">${t('Save attendance')}</button></div></section>`;
  page.querySelector('#labour-date').addEventListener('change', event => { labourDate = event.target.value || isoToday(); renderLabour(); });
}
async function saveAttendance(button) {
  if (planBlocked()) return;
  const save = [];
  const remove = [];
  page.querySelectorAll('[data-attendance-row]').forEach(row => {
    const worker = (data.workers || []).find(item => item.id === row.dataset.attendanceRow);
    const existing = (data.attendance || []).find(item => item.id === row.dataset.entry);
    const status = row.querySelector('[name="status"]').value;
    const customerId = row.querySelector('[name="site"]').value;
    if (!status) { if (existing) remove.push(existing.id); return; }
    if (existing && existing.status === status && existing.customerId === customerId) return;
    save.push({ id: existing?.id || `AT-${crypto.randomUUID().slice(0, 8).toUpperCase()}`, workerId: worker.id, date: labourDate, status, wage: existing ? existing.wage : worker.dailyWage, customerId, note: existing?.note || '' });
  });
  if (!save.length && !remove.length) { toast(t('Nothing changed.')); return; }
  button.disabled = true;
  try {
    if (save.length) await saveWorkspaceRecords(supabaseClient, profile, 'attendance', save);
    for (const id of remove) await deleteLabourRecord(supabaseClient, profile.organization_id, 'attendance', id);
    data = await loadWorkspace(supabaseClient, profile);
    render();
    toast(t('Attendance saved for {date}', { date: date(labourDate) }));
  } catch (error) { button.disabled = false; toast(errorMessage(error, t('Save failed. Try again.'))); }
}
function openWorkerForm(worker = null) {
  if (planBlocked()) return;
  const item = worker || { name: '', phone: '', skill: '', dailyWage: '', active: true };
  showModal(worker ? t('Edit worker') : t('Add worker'), t('Daily wage is what one full day pays. A half day pays half.'), `<div class="form-grid"><div class="field"><label for="worker-name">${t('Name *')}</label><input id="worker-name" name="name" required maxlength="120" value="${esc(item.name)}"></div><div class="field"><label for="worker-phone">${t('Phone')}</label><input id="worker-phone" name="phone" type="tel" inputmode="tel" maxlength="18" value="${esc(item.phone)}"></div><div class="field"><label for="worker-skill">${t('Work')}</label><input id="worker-skill" name="skill" list="worker-skills" maxlength="60" placeholder="${esc(t('e.g. Mason, Helper'))}" value="${esc(item.skill)}"><datalist id="worker-skills">${workerSkills.map(skill => `<option value="${skill}">`).join('')}</datalist></div><div class="field"><label for="worker-wage">${t('Daily wage (₹) *')}</label><input id="worker-wage" name="wage" type="number" min="0" step="any" required value="${esc(String(item.dailyWage))}"></div><label class="trade-check"><input type="checkbox" name="active" ${item.active ? 'checked' : ''}> <span>${t('Working now (shows in attendance)')}</span></label></div>`, t('Save worker'), async values => {
    const name = String(values.get('name') || '').trim();
    if (!name) throw new Error(t('Enter the worker’s name.'));
    const entry = { id: worker?.id || `WK-${crypto.randomUUID().slice(0, 8).toUpperCase()}`, name, phone: String(values.get('phone') || '').trim(), skill: String(values.get('skill') || '').trim(), dailyWage: Math.max(0, Number(values.get('wage')) || 0), active: values.get('active') === 'on' };
    await saveWorkspaceRecords(supabaseClient, profile, 'workers', [entry]);
    data = await loadWorkspace(supabaseClient, profile);
    closeModal(); render(); toast(t('Worker saved'));
  });
}
// Advances and wages paid to a worker, with the history; a payment entered by mistake can be deleted.
function openWorkerPayment(workerId) {
  if (planBlocked()) return;
  const worker = (data.workers || []).find(item => item.id === workerId);
  if (!worker) return;
  const payments = (data.workerPayments || []).filter(item => item.workerId === workerId);
  const balance = workerBalance(workerId, data.attendance || [], data.workerPayments || []);
  const history = payments.length ? `<ol class="report-list payment-list">${payments.slice(0, 20).map(payment => `<li><span>${date(payment.date)} · ${esc(t(payment.kind))} · ${esc(t(payment.method))}${payment.note ? ` · ${esc(payment.note)}` : ''}</span><strong>${money(payment.amount)}</strong><button type="button" class="row-action" data-delete-worker-payment="${esc(payment.id)}" aria-label="${esc(t('Delete payment'))}" title="${esc(t('Delete payment'))}">${icons.close}</button></li>`).join('')}</ol>` : `<p class="panel-note">${esc(t('No payments recorded yet.'))}</p>`;
  const summary = `<div class="invoice-total"><div><span>${t('Earned')}</span><strong>${money(balance.earned)}</strong></div><div><span>${t('Paid so far')}</span><strong>${money(balance.paid)}</strong></div><div class="grand"><span>${t('Balance')}</span><strong>${money(balance.due)}</strong></div></div>`;
  showModal(t('Pay {name}', { name: worker.name }), worker.skill, `${summary}${history}<div class="form-grid"><div class="field"><label for="wp-kind">${t('Type')}</label><select id="wp-kind" name="kind">${workerPaymentKinds.map(kind => `<option value="${kind}">${t(kind)}</option>`).join('')}</select></div><div class="field"><label for="wp-amount">${t('Amount (₹) *')}</label><input id="wp-amount" name="amount" type="number" min="1" step="any" required value="${balance.due > 0 ? balance.due : ''}"></div><div class="field"><label for="wp-date">${t('Date')}</label><input id="wp-date" name="date" type="date" required value="${isoToday()}" max="${isoToday()}"></div><div class="field"><label for="wp-method">${t('Paid by')}</label><select id="wp-method" name="method">${paymentMethods.map(method => `<option value="${method}">${t(method)}</option>`).join('')}</select></div><div class="field full"><label for="wp-note">${t('Note')}</label><input id="wp-note" name="note" maxlength="200"></div></div>`, t('Save payment'), async values => {
    const amount = Math.round(Number(values.get('amount')) * 100) / 100;
    if (!(amount > 0)) throw new Error(t('Enter an amount above zero.'));
    await saveWorkspaceRecords(supabaseClient, profile, 'workerPayments', [{ id: `WP-${crypto.randomUUID().slice(0, 8).toUpperCase()}`, workerId, date: String(values.get('date')), amount, kind: String(values.get('kind')), method: String(values.get('method')), note: String(values.get('note') || '') }]);
    data = await loadWorkspace(supabaseClient, profile);
    closeModal(); render(); toast(t('Payment saved'));
  });
}
async function removeWorkerPayment(id) {
  if (planBlocked()) return;
  if (!confirm(t('Delete this payment? Use it only for a payment recorded by mistake.'))) return;
  try { await deleteLabourRecord(supabaseClient, profile.organization_id, 'worker_payments', id); data = await loadWorkspace(supabaseClient, profile); closeModal(); render(); toast(t('Payment deleted')); }
  catch (error) { toast(errorMessage(error, t('Try again.'))); }
}
function markAllPresent() {
  page.querySelectorAll('[data-attendance-row] [name="status"]').forEach(select => { if (!select.value) select.value = 'Present'; });
}
// The seller details printed on quotations and GST invoices.
function openBusinessForm() {
  if (profile.role !== 'owner') { toast(t('Only the owner can change business details')); return; }
  const item = organization || {};
  showModal(t('Business details'), t('Printed as the seller on quotations and GST invoices'), `<div class="form-grid"><div class="field full"><label for="name">${t('Business name *')}</label><input id="name" name="name" required maxlength="160" value="${esc(item.name || '')}"></div><div class="field"><label for="gstin">${t('GSTIN')}</label><input id="gstin" name="gstin" maxlength="15" value="${esc(item.gstin || '')}"></div><div class="field"><label for="state">${t('State')}</label><select id="state" name="state">${stateOptions(item.state_code || '')}</select></div><div class="field full"><label for="address">${t('Business address')}</label><textarea id="address" name="address" maxlength="300">${esc(item.address || '')}</textarea></div><div class="field"><label for="phone">${t('Business phone')}</label><div class="phone-row"><input name="country_code" aria-label="${t('Country code')}" inputmode="tel" maxlength="5" value="${esc(splitPhone(item.phone).code)}"><input id="phone" name="phone" type="tel" required inputmode="tel" maxlength="18" value="${esc(splitPhone(item.phone).number)}"></div></div><div class="field"><label for="upi">${t('UPI ID (optional)')}</label><input id="upi" name="upi" autocapitalize="none" autocomplete="off" maxlength="320" placeholder="name@okhdfcbank" value="${esc(item.upi_id || '')}"><small>${t('Unpaid invoices show a scan-to-pay QR code for the bill amount.')}</small></div><div class="field full"><label>${t('Type of business')}</label>${businessTypeChecks(item.business_types || [])}</div></div>`, t('Save details'), async form => {
    const businessTypes = form.getAll('trade').map(String);
    const values = Object.fromEntries(form.entries());
    values.businessTypes = businessTypes;
    values.phone = joinPhone(values.country_code, values.phone);
    if (!validPhone(values.phone)) throw new Error(t('Enter a valid mobile number and country code.'));
    if (values.upi.trim() && !validUpi(values.upi)) throw new Error(t('Enter a valid UPI ID, for example name@okhdfcbank.'));
    organization = await updateOrganization(supabaseClient, profile.organization_id, { ...values, state: values.state || stateFromGstin(values.gstin) });
    closeModal(); render(); toast(t('Business details saved'));
  });
}
function openAccountSettings() {
  const businessName = `<strong>${esc(organization?.name || t('your business'))}</strong>`;
  const consequence = profile.role === 'owner'
    ? `${t('If you are the only owner, this permanently deletes the {business} workspace: every customer, service job, product, invoice and feedback item, and the login of every technician, shop and customer you invited. This cannot be undone. GST rules require you to keep invoices for six years, so export them first.', { business: businessName })} <button class="button secondary" type="button" data-action="export-invoices">${t('Export invoices')}</button>`
    : t('This permanently deletes your login and the feedback you submitted. This cannot be undone. {business} keeps the records it needs for service history and GST invoices; contact them directly if you want those removed.', { business: businessName });
  showModal(t('My account'), `${profile.login_email} · ${t(roleLabels[profile.role] || profile.role)}`, `${planSection()}<div class="field account-language">${languagePicker('account-language')}</div><div class="notice"><strong>${t('Signed in on another device?')}</strong> ${t('Sign out everywhere else so you can sign in on a new device. This device stays signed in.')} <button class="button secondary" type="button" data-action="sign-out-others">${t('Sign out of other devices')}</button></div><div class="notice"><strong>${t('Delete account.')}</strong> ${consequence}</div><div class="field"><label for="delete-confirm">${t('Type DELETE to confirm')}</label><input id="delete-confirm" name="confirm" autocomplete="off" required></div>`, t('Delete account'), async form => {
    if (form.get('confirm').trim() !== 'DELETE') throw new Error(t('Type DELETE to confirm'));
    await deleteAccount(supabaseClient);
    closeModal();
    await supabaseClient.auth.signOut({ scope: 'local' });
    renderAuth('sign-in', t('Your account has been deleted.'));
  });
  document.querySelector('#active-form [type="submit"]').classList.add('danger');
  showReferralProgress();
}
async function signOutOtherDevices(button) {
  if (offlineSince) { toast(t('You are offline. Try again once you are back online.')); return; }
  button.disabled = true;
  const { error } = await supabaseClient.auth.signOut({ scope: 'others' });
  button.disabled = false;
  toast(error ? errorMessage(error, t('Could not sign out other devices. Try again.')) : t('Signed out of all other devices'));
}
function openProductForm() {
  if (profile.role !== 'owner') { toast(t('Only the owner can change catalogue items')); return; }
  if (planBlocked()) return;
  const categories = productCategories;
  showModal(t('Add catalogue item'), t('Set customer, technician and shop pricing'), `<div class="form-grid"><div class="field full"><label for="catalog-pick">${t('Choose from catalogue')}</label><input id="catalog-pick" list="catalog-items" autocomplete="off" placeholder="${esc(t('Search model or part, e.g. split AC, Kent Grand, compressor'))}"><datalist id="catalog-items">${catalog.map(item => `<option value="${esc(item.name)}" label="${esc(t(groupLabel(item)))}"></option>`).join('')}</datalist><small>${t('Fills in the name, HSN and GST. Not listed? Type your own product below.')}</small></div><div class="field"><label for="name">${t('Product name *')}</label><input id="name" name="name" required></div><div class="field"><label for="category">${t('Category')}</label><select id="category" name="category">${categories.map(category => `<option value="${category}">${t(category)}</option>`).join('')}</select></div><div class="field full"><label for="description">${t('Description')}</label><input id="description" name="description"></div><div class="field"><label for="barcode">${t('Barcode')}</label><input id="barcode" name="barcode" maxlength="64" autocomplete="off" placeholder="${esc(t('Scan or type the code on the pack'))}"></div><div class="field"><label for="hsn">${t('HSN / SAC code (needed for GST invoices)')}</label><input id="hsn" name="hsn" maxlength="8" inputmode="numeric" placeholder="${esc(t('e.g. 8421'))}"></div><div class="field"><label for="unit">${t('Unit')}</label><select id="unit" name="unit">${productUnits.map(unit => `<option>${unit}</option>`).join('')}</select></div><div class="field"><label for="customer">${t('Customer price (₹)')}</label><input id="customer" name="customer" type="number" min="0" step="any" required></div><div class="field"><label for="technician">${t('Technician price (₹)')}</label><input id="technician" name="technician" type="number" min="0" step="any" required></div><div class="field"><label for="shop">${t('Shop price (₹)')}</label><input id="shop" name="shop" type="number" min="0" step="any" required></div><div class="field" id="stock-field"><label for="stock">${t('Stock quantity')}</label><input id="stock" name="stock" type="number" min="0" step="any" value="0"></div><div class="field"><label for="gst">${t('GST rate (%)')}</label><input id="gst" name="gst" type="number" min="0" max="100" value="18"></div><div class="field full"><label for="photo">${t('Photo (optional)')}</label><input id="photo" name="photo" type="file" accept="image/jpeg,image/png,image/webp"><small>${t('Without a photo, the product shows an icon for its type.')}</small></div></div>`, t('Add product'), async form => {
    const { photo, ...value } = Object.fromEntries(form.entries());
    if (value.barcode && productByCode(data.products.filter(item => item.barcode), String(value.barcode))) { toast(t('Another product already has this barcode.')); return; }
    const id = `P-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
    const image = photo && photo.size ? await uploadProductImage(supabaseClient, organization.id, id, await resizePhoto(photo)) : '';
    const item = { ...value, id, image, customer: Number(value.customer), technician: Number(value.technician), shop: Number(value.shop), stock: isService(value) ? 0 : Number(value.stock), gst: Number(value.gst) };
    await save('products', [item]);
    data.products.push(item);
    closeModal(); render(); toast(t('Product added to catalogue'));
  });
  // Picking a catalogue item fills in its details; prices and stock stay for the owner to enter.
  const form = document.getElementById('active-form');
  form.querySelector('#catalog-pick').addEventListener('input', event => {
    const item = catalogItem(event.target.value);
    if (!item) return;
    form.elements.name.value = item.name;
    form.elements.category.value = item.category;
    form.elements.hsn.value = item.hsn;
    form.elements.unit.value = item.unit;
    form.elements.gst.value = String(item.gst);
    showStock();
    form.elements.customer.focus();
  });
  // A service (labour, a visit) keeps no stock.
  const showStock = () => { form.querySelector('#stock-field').hidden = isService({ category: form.elements.category.value }); };
  form.elements.category.addEventListener('change', showStock);
}
// A new quotation or invoice; from a quotation, an invoice with its customer, items and prices.
function openSaleForm(type = 'Quotation', from = null, onlySections = null) {
  if (profile.role !== 'owner') { toast(t('Only the owner can create quotations or invoices')); return; }
  if (planBlocked()) return;
  if (!data.products.length) { toast(t('Add a product before creating a document')); return; }
  const options = data.products.map(item => `<option value="${esc(item.id)}" data-price="${price(item)}">${esc(item.name)} · ${money(price(item))}</option>`).join('');
  const lineItem = `<div class="field sale-section-field"><label>${t('Section')}</label><input name="section" class="sale-section" list="boq-sections" maxlength="80" placeholder="${esc(t('e.g. Foundation'))}"></div><div class="field"><label>${t('Product')}</label><select name="productId" class="sale-product">${options}</select></div><div class="field"><label>${t('Qty')}</label><input name="qty" class="sale-qty" type="number" min="0.01" step="any" value="1" required></div><div class="field"><label>${t('Unit price ₹')}</label><input name="price" class="sale-price" type="number" min="0" value="${price(data.products[0])}" required></div><div class="field"><label>${t('Discount ₹')}</label><input name="discount" class="sale-discount" type="number" min="0" step="0.01" value="0"></div><button class="row-action remove-line" type="button" aria-label="${esc(t('Remove line'))}">${icons.close}</button>`;
  // A bill of quantities (contractors): lines grouped into sections with subtotals. From a quotation
  // in sections, an invoice can bill some sections now (one stage) and the rest later.
  const fromSections = from ? [...new Set(from.items.map(item => item.section || '').filter(Boolean))] : [];
  const boqChoice = isLabourBusiness() || fromSections.length ? `<div class="field full"><label class="price-toggle"><input type="checkbox" id="boq-check" ${fromSections.length ? 'checked' : ''}> ${t('Group items into sections (BOQ)')}</label>${fromSections.length && type === 'Invoice' ? `<div class="bill-sections"><small>${t('Sections to bill now')}</small>${fromSections.map(name => `<label class="trade-check"><input type="checkbox" name="bill-section" value="${esc(name)}" ${!onlySections || onlySections.includes(name) ? 'checked' : ''}> <span>${esc(name)}</span></label>`).join('')}</div>` : ''}</div>` : '';
  // Only a GST-registered business may charge GST on an invoice.
  const gstHint = organization?.gstin ? '' : `<small>${t('Add your GSTIN in Accounts → Business details to charge GST on invoices.')}</small>`;
  showModal(type === 'Invoice' ? t('New invoice') : t('New quotation'), t('Choose a customer, products and GST treatment'), `<div class="form-grid"><div class="field"><label for="docType">${t('Document type')}</label><select id="docType" name="docType"><option value="Quotation" ${type === 'Quotation' ? 'selected' : ''}>${t('Quotation')}</option><option value="Invoice" ${type === 'Invoice' ? 'selected' : ''}>${t('Invoice')}</option></select></div><div class="field"><label for="customerId">${t('Customer *')}</label><select id="customerId" name="customerId" required>${data.customers.some(item => item.id === walkInCustomerId) ? '' : `<option value="${walkInCustomerId}">${t('Walk-in customer')}</option>`}${customerOptions()}</select></div><div class="field"><label for="date">${t('Document date')}</label><input id="date" name="date" type="date" required value="${new Date().toISOString().slice(0, 10)}"></div><div class="field"><label for="due">${t('Valid until / due date')}</label><input id="due" name="due" type="date" value="${new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10)}"></div>${boqChoice}<div class="field full"><label>${t('Line items')}</label><div id="line-items"><div class="line-item">${lineItem}</div></div><datalist id="boq-sections">${boqSections.map(name => `<option value="${esc(name)}">`).join('')}</datalist><button class="button secondary" id="add-line" type="button">${icons.plus} ${t('Add line item')}</button></div><div class="field full"><label class="price-toggle"><input type="checkbox" name="gst" id="gst-check" ${organization?.gstin ? 'checked' : ''}> ${t('Apply GST at each product’s rate')}</label>${gstHint}</div><div class="field full"><div class="invoice-total" id="sale-total"></div></div></div>`, t('Save document'), async (values, form) => {
    const ids = form.querySelectorAll('.sale-product');
    const quantities = form.querySelectorAll('.sale-qty');
    const prices = form.querySelectorAll('.sale-price');
    const discounts = form.querySelectorAll('.sale-discount');
    const sections = form.querySelectorAll('.sale-section');
    const boq = Boolean(form.querySelector('#boq-check')?.checked);
    const items = [...ids].map((select, index) => ({ productId: select.value, qty: Number(quantities[index].value), price: Number(prices[index].value), discount: Number(discounts[index].value) || 0, section: boq ? sections[index].value.trim() : '' }));
    if (items.some(item => !(item.qty > 0) || item.price < 0)) { toast(t('Check item quantities and prices')); return; }
    if (items.some(item => item.discount < 0 || item.discount > item.qty * item.price)) { toast(t('A discount cannot be more than the line amount')); return; }
    if (values.get('customerId') === walkInCustomerId) await ensureWalkInCustomer(supabaseClient, profile, data.customers);
    const document = { type: values.get('docType'), customerId: values.get('customerId'), date: values.get('date'), due: values.get('due'), items, gst: values.has('gst') };
    await createSalesDocument(supabaseClient, document);
    data = await loadWorkspace(supabaseClient, profile);
    closeModal(); render(); toast(document.type === 'Invoice' ? t('Invoice saved') : t('Quotation saved'));
  }, true);
  const modal = document.getElementById('modal-root');
  const updateTotal = () => {
    const lines = [...modal.querySelectorAll('.line-item')].map(row => ({
      qty: Number(row.querySelector('.sale-qty').value) || 0,
      price: Number(row.querySelector('.sale-price').value) || 0,
      discount: Number(row.querySelector('.sale-discount').value) || 0,
      gst: product(row.querySelector('.sale-product').value).gst
    }));
    const bill = taxBreakup(lines, { gstEnabled: modal.querySelector('#gst-check').checked });
    const gst = bill.total - bill.taxable;
    modal.querySelector('#sale-total').innerHTML = `${bill.discount ? `<div><span>${t('Discount')}</span><strong>−${money(bill.discount)}</strong></div>` : ''}<div><span>${t('Taxable value')}</span><strong>${money(bill.taxable)}</strong></div><div><span>${gst ? t('GST (product rates)') : t('GST (not applied)')}</span><strong>${money(gst)}</strong></div><div class="grand"><span>${t('Total')}</span><strong>${money(bill.total)}</strong></div>`;
  };
  const bindRow = row => {
    row.querySelector('.sale-product').addEventListener('change', event => { row.querySelector('.sale-price').value = price(product(event.target.value)); updateTotal(); });
    row.querySelectorAll('input').forEach(input => input.addEventListener('input', updateTotal));
    row.querySelector('.remove-line').addEventListener('click', () => { if (modal.querySelectorAll('.line-item').length > 1) { row.remove(); updateTotal(); } });
  };
  bindRow(modal.querySelector('.line-item'));
  // The title follows the chosen document type.
  modal.querySelector('#docType').addEventListener('change', event => { modal.querySelector('.modal-head h2').textContent = event.target.value === 'Invoice' ? t('New invoice') : t('New quotation'); });
  modal.querySelector('#gst-check').addEventListener('change', updateTotal);
  modal.querySelector('#add-line').addEventListener('click', () => { const row = document.createElement('div'); row.className = 'line-item'; row.innerHTML = lineItem; modal.querySelector('#line-items').append(row); bindRow(row); updateTotal(); });
  const boqCheck = modal.querySelector('#boq-check');
  const showSections = () => modal.querySelector('#line-items').classList.toggle('boq', Boolean(boqCheck?.checked));
  boqCheck?.addEventListener('change', showSections);
  showSections();
  if (from) {
    // The quotation's customer, GST choice and items, at the quoted prices and discounts; for a BOQ,
    // only the lines of the sections chosen to bill now.
    const fill = () => {
      const chosen = new Set([...modal.querySelectorAll('[name="bill-section"]:checked')].map(input => input.value));
      const billAll = !modal.querySelector('[name="bill-section"]');
      const items = from.items.filter(item => data.products.some(productItem => productItem.id === item.productId) && (billAll || !item.section || chosen.has(item.section)));
      modal.querySelectorAll('.line-item').forEach((row, index) => { if (index) row.remove(); });
      items.forEach((item, index) => {
        if (index) modal.querySelector('#add-line').click();
        const row = modal.querySelectorAll('.line-item')[index];
        row.querySelector('.sale-product').value = item.productId;
        row.querySelector('.sale-qty').value = String(item.qty);
        row.querySelector('.sale-price').value = String(item.price);
        row.querySelector('.sale-discount').value = String(item.discount || 0);
        row.querySelector('.sale-section').value = item.section || '';
      });
      updateTotal();
    };
    modal.querySelector('#customerId').value = from.customerId;
    modal.querySelector('#gst-check').checked = Boolean(from.gst && organization?.gstin);
    modal.querySelectorAll('[name="bill-section"]').forEach(input => input.addEventListener('change', fill));
    fill();
    modal.querySelector('.modal-head p').textContent = t('From quotation {id}', { id: from.id });
  }
  updateTotal();
}
// Adds or updates many products at once from the dealer's price list: pasted from Excel or a CSV
// file. Shows what will happen before anything is saved.
function openImportForm() {
  if (profile.role !== 'owner') return;
  if (planBlocked()) return;
  let result = { products: [], errors: [] };
  const reasons = { name: t('no product name'), price: t('no valid customer price'), gst: t('GST must be 0 to 100') };
  showModal(t('Import price list'), t('Add many products at once from Excel or a CSV file'), `<ol class="import-steps"><li>${t('Put your products in Excel with columns like Name, HSN, GST %, Customer price, Technician price, Shop price, Stock.')} <button type="button" class="link-button" data-download-template>${t('Download the template')}</button></li><li>${t('Select the rows in Excel (with the heading row), copy, and paste below. Or choose a CSV file.')}</li></ol><div class="field full"><label for="import-text">${t('Paste from Excel')}</label><textarea id="import-text" rows="7" placeholder="Name&#9;Customer price&#9;Stock"></textarea></div><div class="field full"><label for="import-file">${t('Or choose a CSV file')}</label><input id="import-file" type="file" accept=".csv,.txt,text/csv,text/plain"></div><div id="import-preview" class="import-preview"></div>`, t('Import products'), async () => {
    if (!result.products.length) throw new Error(t('Nothing to import yet. Paste your price list or choose a file.'));
    const items = result.products.map(entry => entry.product);
    for (let start = 0; start < items.length; start += 200) await save('products', items.slice(start, start + 200));
    data = await loadWorkspace(supabaseClient, profile);
    closeModal(); render();
    toast(t('{added} products added, {updated} updated', { added: result.products.filter(entry => !entry.update).length, updated: result.products.filter(entry => entry.update).length }));
  }, true);
  const modal = document.getElementById('modal-root');
  const submit = modal.querySelector('[type="submit"]');
  const preview = text => {
    result = parsePriceList(text, { existing: data.products, catalogItem, newId: () => `P-${crypto.randomUUID().slice(0, 8).toUpperCase()}` });
    const added = result.products.filter(entry => !entry.update).length;
    const updated = result.products.length - added;
    submit.disabled = !result.products.length;
    submit.textContent = result.products.length ? t('Import {count} products', { count: result.products.length }) : t('Import products');
    modal.querySelector('#import-preview').innerHTML = !text.trim() ? '' : `<p class="import-summary"><strong>${esc(t('{added} new, {updated} to update', { added, updated }))}</strong>${result.errors.length ? ` · <span class="late">${esc(t('{count} rows skipped', { count: result.errors.length }))}</span>` : ''}</p>${result.errors.length ? `<ul class="import-errors">${result.errors.slice(0, 6).map(error => `<li>${esc(t('Row {line}: {reason}', { line: error.line, reason: reasons[error.reason] }))}</li>`).join('')}</ul>` : ''}${result.products.length ? `<div class="table-scroll"><table><thead><tr><th>${t('Product')}</th><th>HSN</th><th>${t('GST')}</th><th>${t('Customer')}</th><th>${t('Technician')}</th><th>${t('Shop')}</th><th>${t('Stock')}</th></tr></thead><tbody>${result.products.slice(0, 50).map(({ product: item, update }) => `<tr><td><strong>${esc(item.name)}</strong> <span class="status ${update ? 'sent' : ''}">${update ? t('Update') : t('New')}</span></td><td>${esc(item.hsn || '—')}</td><td>${item.gst}%</td><td>${money(item.customer)}</td><td>${money(item.technician)}</td><td>${money(item.shop)}</td><td>${item.stock}</td></tr>`).join('')}</tbody></table></div>${result.products.length > 50 ? `<p class="panel-note">${esc(t('and {count} more', { count: result.products.length - 50 }))}</p>` : ''}` : ''}`;
  };
  submit.disabled = true;
  const textarea = modal.querySelector('#import-text');
  textarea.addEventListener('input', () => preview(textarea.value));
  modal.querySelector('#import-file').addEventListener('change', async event => {
    const file = event.target.files?.[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) { toast(t('That file is too large. Keep it under 2 MB.')); return; }
    textarea.value = await file.text();
    preview(textarea.value);
  });
  modal.querySelector('[data-download-template]').addEventListener('click', () => downloadText({ name: 'tirufix-price-list.csv', text: priceListTemplate }));
}
// Seller, buyer and tax for a document, as it was issued.
function documentDetails(doc) {
  return sharedDocumentDetails(doc, { customer: data.customers.find(item => item.id === doc.customerId), products: data.products, organization });
}
// Prints in a pop-up window (the browser's print screen can also save a PDF).
function printHtml(html) {
  const print = window.open('', '_blank', 'width=900,height=800');
  if (!print) { toast(t('Allow pop-ups to print this document')); return; }
  print.document.write(html);
  print.document.close();
  print.focus();
  print.print();
}
// Saves a text file (CSV) through the browser's download.
function downloadText({ name, text }) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }));
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}
// A spreadsheet (CSV) of every invoice for the accountant.
function exportInvoices() {
  const rows = invoiceRegisterRows(data.documents, documentDetails);
  if (!rows.length) { toast(t('There are no invoices to export yet')); return; }
  const fileName = `${organization?.name || 'tirufix'} invoices ${new Date().toISOString().slice(0, 10)}`;
  const csvCell = value => `"${String(value ?? '').replace(/"/g, '""')}"`;
  const csv = [invoiceRegisterHeader, ...rows].map(row => row.map(csvCell).join(',')).join('\r\n');
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob(['﻿', csv], { type: 'text/csv;charset=utf-8' }));
  link.download = `${fileName}.csv`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}
function printDocument(id) {
  const doc = data.documents.find(item => item.id === id);
  if (!doc) return;
  printHtml(documentHtml(doc, documentDetails(doc)));
}
// The page shell in index.html is written in English; label it in the chosen language.
function setOwnText(element, text) {
  const node = element && [...element.childNodes].find(child => child.nodeType === Node.TEXT_NODE && child.textContent.trim());
  if (node) node.textContent = text;
}
function translateShell() {
  document.title = t('TiruFix – GST billing, service jobs & stock for dealers');
  document.querySelectorAll('.nav-item[data-view]').forEach(button => setOwnText(button, t(viewTitles[button.dataset.view])));
  setOwnText(document.querySelector('.nav-item[data-action="more-menu"]'), t('More'));
  document.querySelector('.nav')?.setAttribute('aria-label', t('Main navigation'));
  setOwnText(document.querySelector('.sidebar .nav-label'), t('Workspace'));
  setOwnText(document.querySelector('.sidebar .brand-caption'), t('SERVICE · SALES · STOCK'));
  setOwnText(document.querySelector('.water-card strong'), t('Every job, accounted for.'));
  setOwnText(document.querySelector('.water-card span'), t('Sales, service and stock in one place.'));
  document.querySelector('.user-chip')?.setAttribute('title', t('My account'));
  setOwnText(document.getElementById('crumb-title'), t(viewTitles[view]));
  setOwnText(document.querySelector('#role-control label'), t('Preview'));
  const roleSelect = document.getElementById('role-select');
  roleSelect.setAttribute('aria-label', t('Preview price list'));
  const tierLabels = { customer: t('Customer prices'), technician: t('Technician prices'), shop: t('Shop prices') };
  roleSelect.querySelectorAll('option').forEach(option => setOwnText(option, tierLabels[option.value] || option.textContent));
  const suggest = document.getElementById('suggest-button');
  suggest.setAttribute('title', t('Send feedback to TiruFix'));
  suggest.setAttribute('aria-label', t('Send feedback to TiruFix'));
  suggest.querySelector('span').textContent = t('Suggest');
  const help = document.getElementById('help-button');
  help.setAttribute('aria-label', t('Chat with us on WhatsApp'));
  help.setAttribute('title', t('Chat with us on WhatsApp'));
  setOwnText(document.getElementById('signout-button'), t('Sign out'));
}
translateShell();
document.querySelectorAll('.nav-item[data-view]').forEach(button => button.addEventListener('click', () => setView(button.dataset.view)));
document.getElementById('role-select').value = roleView;
document.getElementById('role-select').addEventListener('change', event => {
  if (profile?.role !== 'owner') { event.target.value = profile?.role || 'customer'; return; }
  roleView = priceTier(event.target.value);
  localStorage.setItem('clearflow-role', roleView);
  render();
});
document.getElementById('signout-button').addEventListener('click', async () => {
  const { error } = await supabaseClient.auth.signOut();
  if (error) toast(error.message);
});
document.getElementById('suggest-button').addEventListener('click', openAppFeedbackForm);
// Help: a WhatsApp chat with TiruFix support.
document.getElementById('help-button').addEventListener('click', () => window.open(supportLink(t('Hi TiruFix, I need help with the app.')), '_blank', 'noopener'));
// The language picker (sign-in screen and My account). Reloading redraws everything in the new
// language; the session and workspace load again from Supabase.
document.addEventListener('change', event => {
  const select = event.target.closest('[data-language-select]');
  if (!select) return;
  setLanguage(select.value);
  window.location.reload();
});
document.addEventListener('click', event => {
  const action = event.target.closest('[data-action]')?.dataset.action;
  if (action === 'new-customer') openCustomerForm();
  if (action === 'new-job') openJobForm();
  const serviceFor = event.target.closest('[data-schedule-service]')?.dataset.scheduleService;
  if (serviceFor) openJobForm(null, { customerId: serviceFor, type: 'Service / cleaning' });
  if (action === 'new-sale') openSaleForm();
  if (action === 'new-product') openProductForm();
  if (action === 'save-deliveries') saveDeliveries(event.target.closest('[data-action]'));
  if (action === 'save-attendance') saveAttendance(event.target.closest('[data-action]'));
  if (action === 'all-present') markAllPresent();
  if (action === 'new-worker') openWorkerForm();
  if (action === 'new-project') openProjectForm();
  if (action === 'new-stage') openStageForm();
  if (action === 'all-projects') { projectId = ''; renderProjects(); }
  const projectOpen = event.target.closest('[data-open-project]')?.dataset.openProject;
  if (projectOpen) { projectId = projectOpen; renderProjects(); }
  const stageEdit = event.target.closest('[data-edit-stage]')?.dataset.editStage;
  if (stageEdit) openStageForm((data.stages || []).find(item => item.id === stageEdit), (data.stages || []).find(item => item.id === stageEdit)?.customerId);
  const stageDelete = event.target.closest('[data-delete-stage]')?.dataset.deleteStage;
  if (stageDelete) removeStage(stageDelete);
  const stageBill = event.target.closest('[data-bill-stage]')?.dataset.billStage;
  if (stageBill) billStage(stageBill);
  if (action === 'new-room') openRoomForm();
  if (action === 'new-booking') openBookingForm();
  if (action === 'export-register') exportRegister();
  if (action === 'new-trip') openTripForm();
  const counterAddId = event.target.closest('[data-counter-add]')?.dataset.counterAdd;
  if (counterAddId) { counterAdd(counterAddId); document.getElementById('counter-scan')?.focus(); }
  const counterRemove = event.target.closest('[data-counter-remove]')?.dataset.counterRemove;
  if (counterRemove) { counterCart = setCartQty(counterCart, counterRemove, 0); drawCounterBill(); }
  if (action === 'counter-clear') { counterCart = []; counterGiven = ''; drawCounterBill(); }
  if (action === 'counter-save') saveCounterBill(false);
  if (action === 'counter-print') saveCounterBill(true);
  if (action === 'new-vehicle') openVehicleForm();
  if (action === 'new-driver') openDriverForm();
  if (action === 'new-package') openPackageForm();
  const travelTabValue = event.target.closest('[data-travel-tab]')?.dataset.travelTab;
  if (travelTabValue) { travelTab = travelTabValue; renderTravel(); }
  const tripEdit = event.target.closest('[data-edit-trip]')?.dataset.editTrip;
  if (tripEdit) openTripForm((data.trips || []).find(item => item.id === tripEdit));
  const tripStart = event.target.closest('[data-start-trip]')?.dataset.startTrip;
  if (tripStart) openStartTrip(tripStart);
  const tripFinish = event.target.closest('[data-finish-trip]')?.dataset.finishTrip;
  if (tripFinish) openFinishTrip(tripFinish);
  const tripCancel = event.target.closest('[data-cancel-trip]')?.dataset.cancelTrip;
  if (tripCancel) cancelTrip(tripCancel);
  const packageBook = event.target.closest('[data-book-package]')?.dataset.bookPackage;
  if (packageBook) openTripForm(null, { packageId: packageBook });
  const vehicleEdit = event.target.closest('[data-edit-vehicle]')?.dataset.editVehicle;
  if (vehicleEdit) openVehicleForm((data.vehicles || []).find(item => item.id === vehicleEdit));
  const driverEdit = event.target.closest('[data-edit-driver]')?.dataset.editDriver;
  if (driverEdit) openDriverForm((data.drivers || []).find(item => item.id === driverEdit));
  const packageEdit = event.target.closest('[data-edit-package]')?.dataset.editPackage;
  if (packageEdit) openPackageForm((data.tourPackages || []).find(item => item.id === packageEdit));
  const vehicleDelete = event.target.closest('[data-delete-vehicle]')?.dataset.deleteVehicle;
  if (vehicleDelete) removeTravelRecord('vehicles', vehicleDelete, t('Delete this vehicle?'), t('Vehicle deleted'));
  const driverDelete = event.target.closest('[data-delete-driver]')?.dataset.deleteDriver;
  if (driverDelete) removeTravelRecord('drivers', driverDelete, t('Delete this driver?'), t('Driver deleted'));
  const packageDelete = event.target.closest('[data-delete-package]')?.dataset.deletePackage;
  if (packageDelete) removeTravelRecord('tour_packages', packageDelete, t('Delete this tour package?'), t('Tour package deleted'));
  const stayTabValue = event.target.closest('[data-stay-tab]')?.dataset.stayTab;
  if (stayTabValue) { stayTab = stayTabValue; renderStays(); }
  const stayWeek = event.target.closest('[data-stay-week]')?.dataset.stayWeek;
  if (stayWeek) { stayStart = addDays(stayStart || isoToday(), Number(stayWeek)); renderStays(); }
  const roomEdit = event.target.closest('[data-edit-room]')?.dataset.editRoom;
  if (roomEdit) openRoomForm((data.rooms || []).find(item => item.id === roomEdit));
  const roomDelete = event.target.closest('[data-delete-room]')?.dataset.deleteRoom;
  if (roomDelete) removeRoom(roomDelete);
  const roomClean = event.target.closest('[data-room-clean]')?.dataset.roomClean;
  if (roomClean) setRoomStatus(roomClean, 'Clean');
  const bookCell = event.target.closest('[data-book-room]');
  if (bookCell) openBookingForm(null, { roomId: bookCell.dataset.bookRoom, date: bookCell.dataset.bookDate });
  const bookingEdit = event.target.closest('[data-edit-booking]')?.dataset.editBooking;
  if (bookingEdit) openBookingForm((data.bookings || []).find(item => item.id === bookingEdit));
  const checkIn = event.target.closest('[data-check-in]')?.dataset.checkIn;
  if (checkIn) checkInBooking(checkIn);
  const checkOut = event.target.closest('[data-check-out]')?.dataset.checkOut;
  if (checkOut) openCheckOut(checkOut);
  const bookingCancel = event.target.closest('[data-cancel-booking]')?.dataset.cancelBooking;
  if (bookingCancel) cancelBooking(bookingCancel);
  const labourTabValue = event.target.closest('[data-labour-tab]')?.dataset.labourTab;
  if (labourTabValue) { labourTab = labourTabValue; renderLabour(); }
  const workerEdit = event.target.closest('[data-edit-worker]')?.dataset.editWorker;
  if (workerEdit) openWorkerForm((data.workers || []).find(item => item.id === workerEdit));
  const workerPay = event.target.closest('[data-worker-pay]')?.dataset.workerPay;
  if (workerPay) openWorkerPayment(workerPay);
  const workerPaymentDelete = event.target.closest('[data-delete-worker-payment]')?.dataset.deleteWorkerPayment;
  if (workerPaymentDelete) removeWorkerPayment(workerPaymentDelete);
  const deliveryTabValue = event.target.closest('[data-delivery-tab]')?.dataset.deliveryTab;
  if (deliveryTabValue) { deliveryTab = deliveryTabValue; renderDeliveries(); }
  const billFor = event.target.closest('[data-bill-customer]')?.dataset.billCustomer;
  if (billFor) billCustomer(billFor);
  const depositFor = event.target.closest('[data-deposit-customer]')?.dataset.depositCustomer;
  if (depositFor) openDepositForm(depositFor);
  if (action === 'add-from-catalogue') openCatalogPicker();
  if (action === 'save-business-types') saveBusinessTypes(event.target.closest('[data-action]'));
  if (action === 'import-price-list') openImportForm();
  if (action === 'new-amc') openAmcForm();
  const invoiceFrom = event.target.closest('[data-make-invoice]')?.dataset.makeInvoice;
  if (invoiceFrom) openSaleForm('Invoice', data.documents.find(item => item.id === invoiceFrom));
  const paymentsFor = event.target.closest('[data-payments]')?.dataset.payments;
  if (paymentsFor) openPaymentsForm(data.documents.find(item => item.id === paymentsFor));
  const returnFor = event.target.closest('[data-return-items]')?.dataset.returnItems;
  if (returnFor) openReturnForm(data.documents.find(item => item.id === returnFor));
  const paymentDelete = event.target.closest('[data-delete-payment]')?.dataset.deletePayment;
  if (paymentDelete) removePayment(paymentDelete);
  if (action === 'new-purchase') openPurchaseForm();
  const amcEdit = event.target.closest('[data-edit-amc]')?.dataset.editAmc;
  if (amcEdit) openAmcForm((data.amc || []).find(item => item.id === amcEdit));
  const amcRenew = event.target.closest('[data-renew-amc]')?.dataset.renewAmc;
  if (amcRenew) { closeModal(); openAmcForm(null, (data.amc || []).find(item => item.id === amcRenew)); }
  const amcCancel = event.target.closest('[data-cancel-amc]')?.dataset.cancelAmc;
  if (amcCancel) cancelAmc(amcCancel);
  const amcTab = event.target.closest('[data-amc-filter]')?.dataset.amcFilter;
  if (amcTab) { amcFilter = amcTab; renderAmc(); }
  const purchaseDelete = event.target.closest('[data-delete-purchase]')?.dataset.deletePurchase;
  if (purchaseDelete) removePurchase(purchaseDelete);
  if (action === 'add-sample-data') addSamples();
  if (action === 'remove-sample-data') removeSamples();
  if (action === 'open-photo-library') { photoLibraryOpen = true; photoLibraryQuery = ''; renderCatalog(); }
  if (action === 'close-photo-library') { photoLibraryOpen = false; renderCatalog(); }
  if (action === 'new-account') openAccountForm();
  if (action === 'submit-feedback') openFeedbackForm();
  if (action === 'open-app-feedback') { closeModal(); appFeedbackOpen = true; appFeedbackRows = null; render(); }
  if (action === 'close-app-feedback') { appFeedbackOpen = false; render(); }
  const removeFeedback = event.target.closest('[data-remove-app-feedback]')?.dataset.removeAppFeedback;
  if (removeFeedback) deleteAppFeedback(removeFeedback);
  if (action === 'more-menu') openMoreMenu();
  if (action === 'my-account') openAccountSettings();
  if (action === 'business-report') openBusinessReport();
  if (action === 'business-details') openBusinessForm();
  if (action === 'export-invoices') exportInvoices();
  if (action === 'buy-plan') buyPlan(event.target.closest('[data-action]'));
  if (action === 'sign-out-others') signOutOtherDevices(event.target.closest('[data-action]'));
  if (action === 'apply-referral') enterReferral(event.target.closest('[data-action]'));
  const nav = event.target.closest('[data-nav]')?.dataset.nav;
  if (nav) { closeModal(); setView(nav); }
  const customerEdit = event.target.closest('[data-edit-customer]')?.dataset.editCustomer;
  if (customerEdit) openCustomerForm(data.customers.find(item => item.id === customerEdit));
  const jobEdit = event.target.closest('[data-edit-job]')?.dataset.editJob;
  if (jobEdit) openJobForm(data.jobs.find(item => item.id === jobEdit));
  const accountEdit = event.target.closest('[data-edit-account]')?.dataset.editAccount;
  if (accountEdit) openAccountForm(data.accounts.find(item => item.id === accountEdit));
  const printId = event.target.closest('[data-print-doc]')?.dataset.printDoc;
  if (printId) printDocument(printId);
  const sales = event.target.closest('[data-sales-tab]')?.dataset.salesTab;
  if (sales) { salesTab = sales; renderSales(); }
  const catalog = event.target.closest('[data-catalog-tab]')?.dataset.catalogTab;
  if (catalog) { catalogTab = catalog; renderCatalog(); }
  const catalogTypeKey = event.target.closest('[data-catalog-type]')?.dataset.catalogType;
  if (catalogTypeKey) { catalogType = catalogTypeKey; renderCatalog(); }
});
document.addEventListener('change', event => {
  const stageSelect = event.target.closest('[data-stage-status]');
  if (stageSelect) setStageStatus(stageSelect.dataset.stageStatus, stageSelect.value, stageSelect);
  const roomSelect = event.target.closest('[data-room-status]');
  if (roomSelect) setRoomStatus(roomSelect.dataset.roomStatus, roomSelect.value, roomSelect);
  if (event.target.id === 'stay-month') { stayMonth = event.target.value; renderStays(); }
  if (event.target.id === 'travel-month') { travelMonth = event.target.value; renderTravel(); }
  const counterQty = event.target.closest('[data-counter-qty]');
  if (counterQty) { counterCart = setCartQty(counterCart, counterQty.dataset.counterQty, Number(counterQty.value)); drawCounterBill(); }
  if (event.target.name === 'counter-method') { counterMethod = event.target.value; drawCounterBill(); }
  if (event.target.id === 'counter-customer') counterCustomer = event.target.value;
  if (event.target.id === 'counter-gst') { counterGst = event.target.checked; drawCounterBill(); }
  const vehicleSelect = event.target.closest('[data-vehicle-status]');
  if (vehicleSelect) setVehicleStatus(vehicleSelect.dataset.vehicleStatus, vehicleSelect.value, vehicleSelect);
});
// The counter's scan box: typing searches; Enter (which barcode scanners send) adds the item.
document.addEventListener('input', event => {
  if (event.target.id === 'counter-scan') { counterSearch = event.target.value; drawCounterTiles(); }
  if (event.target.id === 'counter-given') { counterGiven = event.target.value; const change = document.getElementById('counter-change'); if (change) change.textContent = money(changeDue(counterBill().total, Number(counterGiven) || 0)); }
});
document.addEventListener('keydown', event => {
  if (event.key === 'Enter' && event.target.id === 'counter-scan') { event.preventDefault(); counterScan(event.target); }
});
document.addEventListener('change', async event => {
  const select = event.target.closest('[data-doc-status]');
  if (!select) return;
  const doc = data.documents.find(item => item.id === select.dataset.docStatus);
  if (!doc) return;
  const next = select.value;
  const restocks = (doc.type === 'Invoice' || doc.type === 'Credit note') && next === 'Cancelled';
  if (planBlocked()) { select.value = doc.status; return; }
  if (next === 'Cancelled' && !confirm(doc.type === 'Credit note' ? t('Cancel {id}? The returned items are taken back out of stock and the invoice balance goes back up. This cannot be undone.', { id: doc.id }) : restocks ? t('Cancel {id}? Its items go back into stock. This cannot be undone.', { id: doc.id }) : t('Cancel {id}? This cannot be undone.', { id: doc.id }))) { select.value = doc.status; return; }
  try {
    await setSalesDocumentStatus(supabaseClient, doc.id, next);
    doc.status = next;
    if (restocks) data = await loadWorkspace(supabaseClient, profile);
    render();
    toast(t('{id} marked {status}', { id: doc.id, status: t(next).toLowerCase() }));
  } catch (error) {
    select.value = doc.status;
    toast(errorMessage(error, t('Could not update document status')));
  }
});
document.addEventListener('change', async event => {
  const statusSelect = event.target.closest('[data-feedback-status]');
  if (!statusSelect) return;
  const entry = data.feedback.find(item => item.id === statusSelect.dataset.feedbackStatus);
  if (!entry) return;
  if (profile.role !== 'owner') { statusSelect.value = entry.status; return; }
  try {
    await setFeedbackStatus(supabaseClient, entry.id, statusSelect.value);
    entry.status = statusSelect.value;
    toast(t('Feedback status updated'));
  } catch (error) {
    statusSelect.value = entry.status;
    toast(errorMessage(error, t('Could not update feedback status')));
  }
});
initializeApp();
