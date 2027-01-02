// GST maths and Supabase data access shared with the web app (../src). They are loaded with
// require() so the bundler includes them while TypeScript uses the types declared here instead of
// type-checking the web project's JavaScript under this app's stricter settings. Only functions
// that need no browser APIs are exposed.
import type { SupabaseClient } from '@supabase/supabase-js';
import type { CatalogItem } from './catalog';
import type { AmcContract, Attendance, Booking, Customer, Delivery, Deposit, Driver, ProjectStage, Room, Trip, Vehicle, Worker, WorkerPayment, Job, LineItem, Organization, Profile, PurchaseBill, SalesDocument, WorkspaceData } from './types';

type TaxLine = { qty: number; price: number; gst: number; discount?: number };
type TaxRow<T> = T & { discount: number; taxable: number; rate: number; cgst: number; sgst: number; igst: number; total: number };
type Bill<T> = { rows: TaxRow<T>[]; interState: boolean; placeOfSupply: string; discount: number; taxable: number; cgst: number; sgst: number; igst: number; total: number };

type GstModule = {
  gstStates: Record<string, string>;
  stateLabel: (code: string) => string;
  stateFromGstin: (gstin: string) => string;
  taxBreakup: <T extends TaxLine>(lines: T[], options: { gstEnabled: boolean; sellerState?: string; buyerState?: string }) => Bill<T>;
  amountInWords: (amount: number) => string;
  validPhone: (value: string) => string;
  joinPhone: (code: string, number: string) => string;
  splitPhone: (value: string | null | undefined) => { code: string; number: string };
  validUpi: (value: string) => string;
};

type Collection = 'customers' | 'products' | 'jobs' | 'feedback' | 'amc' | 'suppliers' | 'deliveries' | 'deposits' | 'workers' | 'attendance' | 'workerPayments' | 'stages' | 'rooms' | 'bookings' | 'vehicles' | 'drivers' | 'packages' | 'trips';
type DueService = { customer: Customer; due: string; daysLeft: number };
type UnpaidInvoice = { doc: SalesDocument; due: string; amount: number; paid: number; daysOverdue: number };
export type MonthReport = {
  sales: number; tax: number; collected: number; pending: number; invoices: number; quotations: number; jobsDone: number; jobsOpen: number;
  purchases: number; purchased: number; inputTax: number; returns: number; creditNotes: number;
  topProducts: { name: string; qty: number; amount: number }[]; topCustomers: { name: string; amount: number }[];
};
type RemindersModule = {
  addMonths: (date: string, months: number) => string;
  firstServiceDate: (installed: string, months: number, today: string) => string;
  serviceDue: (customers: Customer[], jobs: Job[], today: string, days?: number) => DueService[];
  unpaidInvoices: (documents: SalesDocument[], today: string) => UnpaidInvoice[];
  whatsappLink: (phone: string, text?: string) => string;
  monthReport: (data: WorkspaceData, month: string) => MonthReport;
  amcRenewals: (contracts: AmcContract[], today: string, days?: number) => { contract: AmcContract; daysLeft: number }[];
  amcActive: (contract: AmcContract, today: string) => boolean;
  amcRenewal: (contract: AmcContract) => AmcContract;
  purchaseTotals: (bill: PurchaseBill) => { taxable: number; tax: number; total: number };
  documentTotal: (doc: SalesDocument) => number;
  amountPaid: (doc: SalesDocument) => number;
  amountDue: (doc: SalesDocument) => number;
  returnable: (invoice: SalesDocument, documents: SalesDocument[]) => { productId: string; name: string; unit: string; qty: number; price: number }[];
};
export type PartnerSaleRow = {
  partner_id: string; partner_name: string; partner_code: string; partner_phone: string;
  business_id: string; business_name: string; business_phone: string; signed_up: string;
  trial_ends_at: string; paid_until: string | null; plan_interval: string | null;
  first_paid_at: string | null; payments: { id: string; amount: number; paid_at: string }[];
};
type CommissionLine = { amount: number; on: string; note: string };
type BusinessCommission = { row: PartnerSaleRow; status: string; lines: CommissionLine[]; paidTotal: number; earned: number; due: number };
type PartnersModule = {
  commissionRules: { share: number };
  partnerSales: (rows: PartnerSaleRow[], month: string, now?: Date) => { id: string; name: string; code: string; phone: string; businesses: BusinessCommission[]; due: number; earned: number; paying: number; trials: number }[];
};
type DeliveriesModule = {
  jarsHeld: (deliveries: Delivery[], customerId: string) => number;
  depositHeld: (deposits: Deposit[], customerId: string) => { amount: number; jars: number };
  regularCustomers: <T extends { id: string; name: string }>(deliveries: Delivery[], customers: T[], date: string) => T[];
  monthlyBills: (deliveries: Delivery[], products: { id: string; customer?: number; gst: number }[], month: string, gstEnabled: boolean) => { customerId: string; lines: { productId: string; qty: number; price: number; gst: number }[]; cans: number; days: number; total: number; deliveryIds: string[] }[];
};
type PaySheetRow = { workerId: string; name: string; days: number; earned: number; advances: number; paid: number; balance: number };
type LabourModule = {
  attendanceStatuses: string[];
  workerPaymentKinds: string[];
  labourTrades: string[];
  dayValue: (status: string) => number;
  weekStart: (date: string) => string;
  addDays: (date: string, days: number) => string;
  workerBalance: (workerId: string, attendance: Attendance[], payments: WorkerPayment[], upTo?: string) => { earned: number; paid: number; due: number };
  paySheet: (workers: Worker[], attendance: Attendance[], payments: WorkerPayment[], from: string, to: string) => PaySheetRow[];
  paySheetText: (rows: PaySheetRow[], text: { title: string; line: (row: PaySheetRow) => string; total: string }) => string;
};
type ProjectProgress = { total: number; done: number; percent: number; current: ProjectStage | null; late: ProjectStage[]; amount: number; amountDone: number };
type ProjectsModule = {
  stageStatuses: string[];
  stageTemplate: string[];
  stagesOf: (stages: ProjectStage[], customerId: string) => ProjectStage[];
  projectProgress: (stages: ProjectStage[], today: string) => ProjectProgress;
  projectList: (stages: ProjectStage[], customers: { id: string; name: string }[], today: string) => { customerId: string; name: string; stages: ProjectStage[]; progress: ProjectProgress }[];
  stageBar: (stage: ProjectStage, stages: ProjectStage[]) => { left: number; width: number } | null;
  sectionQuotation: (documents: SalesDocument[], customerId: string) => { quotation: SalesDocument; sections: string[] } | null;
};
type StaysModule = {
  bookingStatuses: string[];
  roomStatuses: string[];
  idTypes: string[];
  nationalities: string[];
  stayTrades: string[];
  nightsBetween: (checkIn: string, checkOut: string) => number;
  clashes: (bookings: Booking[], roomId: string, checkIn: string, checkOut: string, exceptId?: string) => Booking[];
  bookingOn: (bookings: Booking[], roomId: string, date: string) => Booking | null;
  sortedRooms: (rooms: Room[]) => Room[];
  roomCalendar: (rooms: Room[], bookings: Booking[], start: string, days: number) => { dates: string[]; rows: { room: Room; cells: { date: string; booking: Booking | null }[] }[] };
  dayBoard: (rooms: Room[], bookings: Booking[], today: string) => { arrivals: Booking[]; departures: Booking[]; inHouse: Booking[]; free: Room[]; upcoming: Booking[]; occupancy: number; dirty: Room[] };
  stayBill: (booking: Booking, room: Room, extras?: { productId: string; qty: number; price: number }[]) => { productId: string; qty: number; price: number; discount: number }[];
  guestRegister: (bookings: Booking[], from: string, to: string) => Booking[];
  registerCsv: (rows: Booking[], guest: (id: string) => { name: string; phone: string; address: string }, roomName: (id: string) => string) => string;
};
export type CartLine = { productId: string; qty: number; price: number; discount: number };
type CounterModule = {
  counterMethods: string[];
  hasCounter: (types: string[]) => boolean;
  cleanCode: (code: string) => string;
  productByCode: <T extends { id: string; barcode?: string }>(products: T[], code: string) => T | null;
  searchProducts: <T extends { id: string; name: string; barcode?: string; hsn?: string }>(products: T[], text: string, sold?: Record<string, number>, limit?: number) => T[];
  soldCounts: (documents: { type: string; status?: string; items: { productId: string }[] }[]) => Record<string, number>;
  addToCart: (cart: CartLine[], productId: string, price: number) => CartLine[];
  setCartQty: (cart: CartLine[], productId: string, qty: number) => CartLine[];
  cartCount: (cart: CartLine[]) => number;
  shortStock: (cart: CartLine[], products: { id: string; category?: string; stock?: number | null }[]) => CartLine[];
  changeDue: (total: number, given: number) => number;
};
type PaperAlert = { id: string; name: string; paper: string; until: string; expired: boolean };
type TravelModule = {
  tripStatuses: string[];
  billingModes: string[];
  vehicleKinds: string[];
  vehicleStatuses: string[];
  travelTrades: string[];
  vehiclePapers: readonly (readonly ['insuranceUntil' | 'permitUntil' | 'fitnessUntil' | 'pollutionUntil', string])[];
  tripDays: (start: string, end: string) => number;
  tripClashes: (trips: Trip[], wanted: { vehicleId?: string; driverId?: string; start: string; end: string }, exceptId?: string) => { vehicle: Trip[]; driver: Trip[] };
  sortedVehicles: (vehicles: Vehicle[]) => Vehicle[];
  kmRun: (trip: Trip) => number;
  billableKm: (trip: Trip) => number;
  tripQty: (trip: Trip) => number;
  tripBill: (trip: Trip, more?: { bataProductId?: string; bata?: number; tollProductId?: string; extras?: { productId: string; qty: number; price: number }[] }) => { productId: string; qty: number; price: number; discount: number }[];
  travelBoard: (vehicles: Vehicle[], trips: Trip[], today: string) => { toStart: Trip[]; onTrip: Trip[]; dueBack: Trip[]; free: Vehicle[]; upcoming: Trip[]; busy: number };
  paperAlerts: (vehicles: Vehicle[], drivers: Driver[], today: string, within?: number) => PaperAlert[];
  tripsInMonth: (trips: Trip[], month: string) => Trip[];
};
type TradesModule = {
  trades: [string, string][];
  tradeKeys: string[];
  tradesOf: (item: { name: string; category: string }) => string[];
  catalogFor: (types: string[]) => CatalogItem[];
  jobTypesFor: (all: string[], types: string[] | undefined) => string[];
  sampleTradeFor: (types: string[] | undefined) => string;
};
type Gstr1Module = {
  gstr1: (documents: SalesDocument[], month: string, detailsFor: (doc: SalesDocument) => DocumentDetails) => { invoices: number; files: { name: string; text: string; rows: number }[] };
};

type DataModule = {
  loadWorkspace: (client: SupabaseClient, profile: Profile) => Promise<WorkspaceData>;
  saveWorkspaceRecords: (client: SupabaseClient, profile: Profile, collection: Collection, records: object[], profiles?: { user_id?: string; id?: string; full_name?: string; name?: string }[]) => Promise<void>;
  createSalesDocument: (client: SupabaseClient, document: { type: SalesDocument['type']; customerId: string; date: string; due: string; gst: boolean; items: Pick<LineItem, 'productId' | 'qty' | 'price' | 'discount' | 'section'>[] }) => Promise<string>;
  setSalesDocumentStatus: (client: SupabaseClient, documentId: string, status: string) => Promise<void>;
  setFeedbackStatus: (client: SupabaseClient, feedbackId: string, status: string) => Promise<void>;
  signedInElsewhere: (client: SupabaseClient) => Promise<boolean>;
  inviteMember: (client: SupabaseClient, invite: { email: string; name: string; phone: string; role: string; linked?: string; address?: string; gstin?: string }) => Promise<Profile>;
  deleteAccount: (client: SupabaseClient) => Promise<unknown>;
  updateOrganization: (client: SupabaseClient, organizationId: string, details: { name: string; gstin: string; address: string; state: string; phone: string; upi?: string; businessTypes?: string[] }) => Promise<Organization>;
  setBusinessTypes: (client: SupabaseClient, organizationId: string, types: string[]) => Promise<Organization>;
  walkInCustomerId: string;
  deleteDelivery: (client: SupabaseClient, organizationId: string, id: string) => Promise<void>;
  billDeliveries: (client: SupabaseClient, organizationId: string, bill: { customerId: string; date: string; due: string; gst: boolean; lines: { productId: string; qty: number; price: number }[]; deliveryIds: string[] }) => Promise<string>;
  ensureWalkInCustomer: (client: SupabaseClient, profile: Profile, customers: { id: string }[]) => Promise<string>;
  loadAuditLog: (client: SupabaseClient, organizationId: string, limit?: number) => Promise<{ id: number; table_name: string; record_id: string; action: string; changed_by: string | null; changed_at: string }[]>;
  uploadProductImage: (client: SupabaseClient, organizationId: string, productId: string, file: ArrayBuffer | Blob, contentType?: string) => Promise<string>;
  removeProductImages: (client: SupabaseClient, paths: string[]) => Promise<void>;
  productImageUrls: (client: SupabaseClient, paths: string[]) => Promise<Record<string, string>>;
  loadCatalogPhotos: (client: SupabaseClient) => Promise<Record<string, string>>;
  isPlatformAdmin: (client: SupabaseClient) => Promise<boolean>;
  uploadCatalogPhoto: (client: SupabaseClient, key: string, file: ArrayBuffer | Blob, contentType?: string) => Promise<void>;
  removeCatalogPhoto: (client: SupabaseClient, key: string) => Promise<void>;
  applyReferral: (client: SupabaseClient, code: string) => Promise<void>;
  appLinks: { website: string; play: string; support: string };
  supportLink: (text: string) => string;
  sendAppFeedback: (client: SupabaseClient, entry: { kind: 'Suggestion' | 'Problem'; page: string; message: string; platform: 'web' | 'android' | 'ios'; appVersion: string }) => Promise<void>;
  loadAppFeedback: (client: SupabaseClient) => Promise<AppFeedback[]>;
  loadBusinesses: (client: SupabaseClient) => Promise<Business[]>;
  loadPartnerSales: (client: SupabaseClient) => Promise<PartnerSaleRow[]>;
  createPurchaseBill: (client: SupabaseClient, bill: PurchaseBill) => Promise<void>;
  deletePurchaseBill: (client: SupabaseClient, id: string) => Promise<void>;
  recordPayment: (client: SupabaseClient, payment: { id: string; documentId: string; amount: number; date: string; method: string; note?: string; settles: boolean }) => Promise<void>;
  deletePayment: (client: SupabaseClient, id: string) => Promise<void>;
  deleteLabourRecord: (client: SupabaseClient, organizationId: string, table: 'attendance' | 'worker_payments' | 'project_stages' | 'rooms' | 'room_bookings' | 'vehicles' | 'drivers' | 'tour_packages' | 'trips', id: string) => Promise<void>;
  loadReferrals: (client: SupabaseClient) => Promise<{ signed_up: number; paying: number; months_given: number; is_partner: boolean } | null>;
  createCreditNote: (client: SupabaseClient, note: { invoiceId: string; date: string; reason?: string; items: { productId: string; qty: number }[] }) => Promise<string>;
  paymentMethods: string[];
  isSample: (id: string) => boolean;
  addSampleData: (client: SupabaseClient, profile: Profile, trade?: string) => Promise<unknown>;
  sampleTrades: [string, string][];
  removeSampleData: (client: SupabaseClient, organizationId: string) => Promise<number>;
  removeAppFeedback: (client: SupabaseClient, id: string) => Promise<void>;
};

export type Business = {
  id: string; name: string; phone: string; owner_name: string | null; owner_email: string | null; signed_up: string;
  trial_ends_at: string; paid_until: string | null; plan_interval: string | null; last_sign_in: string | null; last_activity: string | null;
  customers: number; products: number; jobs: number; invoices: number; invoices_30d: number; team: number;
};
export type AppFeedback = { id: string; created_at: string; business: string; role: string; name: string; email: string; phone: string; kind: 'Suggestion' | 'Problem'; page: string; message: string; platform: string; app_version: string };

type ProductLike = { name: string; category: string };
type ProductIconsModule = {
  productKind: (product: ProductLike) => string;
  productArtSvg: (product: ProductLike) => string;
  catalogPhotoUrl: (product: ProductLike, photos: Record<string, string>, builtInBase?: string) => string;
  photoCredits: (products: ProductLike[]) => { file: string; credit: string; link: string }[];
  productKinds: string[];
  productKindLabels: Record<string, string>;
  applianceGroup: (product: ProductLike) => string;
  applianceGroups: [string, string][];
  groupsIn: (products: ProductLike[]) => [string, string][];
};

export type DocumentDetails = {
  seller: { name: string; gstin: string; address: string; state: string; phone?: string };
  buyer: { name: string; gstin: string; address: string; state: string };
  sellerState: string;
  // The business's UPI ID for the scan-to-pay QR code ('' for none).
  upi?: string;
  buyerState: string;
  tax: Bill<LineItem>;
};
type DocumentsModule = {
  documentDetails: (doc: SalesDocument, context: { customer: object | undefined; products: object[]; organization: Organization | null }) => DocumentDetails;
  documentHtml: (doc: SalesDocument, details: DocumentDetails) => string;
  invoiceRegisterRows: (documents: SalesDocument[], detailsFor: (doc: SalesDocument) => DocumentDetails) => (string | number)[][];
  invoiceRegisterHtml: (title: string, rows: (string | number)[][]) => string;
  boqSections: string[];
};

// eslint-disable-next-line @typescript-eslint/no-require-imports
const gst: GstModule = require('../../../src/gst.js');
// eslint-disable-next-line @typescript-eslint/no-require-imports
const documents: DocumentsModule = require('../../../src/documents.js');
export const { documentDetails, documentHtml, invoiceRegisterRows, invoiceRegisterHtml, boqSections } = documents;
// eslint-disable-next-line @typescript-eslint/no-require-imports
const data: DataModule = require('../../../src/supabase-data.js');
// eslint-disable-next-line @typescript-eslint/no-require-imports
const reminders: RemindersModule = require('../../../src/reminders.js');
export const { addMonths, firstServiceDate, serviceDue, unpaidInvoices, whatsappLink, monthReport, amcRenewals, amcActive, amcRenewal, purchaseTotals, documentTotal, amountPaid, amountDue, returnable } = reminders;
// eslint-disable-next-line @typescript-eslint/no-require-imports
const gstr1Module: Gstr1Module = require('../../../src/gstr1.js');
export const { gstr1 } = gstr1Module;
// eslint-disable-next-line @typescript-eslint/no-require-imports
const partnersModule: PartnersModule = require('../../../src/partners.js');
export const { commissionRules, partnerSales } = partnersModule;
// eslint-disable-next-line @typescript-eslint/no-require-imports
const tradesModule: TradesModule = require('../../../src/trades.js');
export const { trades, tradeKeys, tradesOf, catalogFor, jobTypesFor, sampleTradeFor } = tradesModule;
// eslint-disable-next-line @typescript-eslint/no-require-imports
const deliveriesModule: DeliveriesModule = require('../../../src/deliveries.js');
export const { jarsHeld, depositHeld, regularCustomers, monthlyBills } = deliveriesModule;
// eslint-disable-next-line @typescript-eslint/no-require-imports
const labourModule: LabourModule = require('../../../src/labour.js');
// eslint-disable-next-line @typescript-eslint/no-require-imports
const projectsModule: ProjectsModule = require('../../../src/projects.js');
export const { stageStatuses, stageTemplate, stagesOf, projectProgress, projectList, stageBar, sectionQuotation } = projectsModule;
export const { attendanceStatuses, workerPaymentKinds, labourTrades, dayValue, weekStart, addDays, workerBalance, paySheet, paySheetText } = labourModule;
// eslint-disable-next-line @typescript-eslint/no-require-imports
const staysModule: StaysModule = require('../../../src/stays.js');
export const { bookingStatuses, roomStatuses, idTypes, nationalities, stayTrades, nightsBetween, clashes, bookingOn, sortedRooms, roomCalendar, dayBoard, stayBill, guestRegister, registerCsv } = staysModule;
// eslint-disable-next-line @typescript-eslint/no-require-imports
const counterModule: CounterModule = require('../../../src/counter.js');
export const { counterMethods, hasCounter, cleanCode, productByCode, searchProducts, soldCounts, addToCart, setCartQty, cartCount, shortStock, changeDue } = counterModule;
// eslint-disable-next-line @typescript-eslint/no-require-imports
const travelModule: TravelModule = require('../../../src/travel.js');
export const { tripStatuses, billingModes, vehicleKinds, vehicleStatuses, travelTrades, vehiclePapers, tripDays, tripClashes, sortedVehicles, kmRun, billableKm, tripQty, tripBill, travelBoard, paperAlerts, tripsInMonth } = travelModule;
// eslint-disable-next-line @typescript-eslint/no-require-imports
const icons: ProductIconsModule = require('../../../src/product-icons.js');
export const { productKind, productArtSvg, catalogPhotoUrl, photoCredits, productKinds, productKindLabels, applianceGroup, applianceGroups, groupsIn } = icons;

export const { gstStates, stateLabel, stateFromGstin, taxBreakup, amountInWords, validPhone, joinPhone, splitPhone, validUpi } = gst;
export const {
  loadWorkspace, saveWorkspaceRecords, createSalesDocument, setSalesDocumentStatus, setFeedbackStatus,
  signedInElsewhere, inviteMember, deleteAccount, updateOrganization, setBusinessTypes, walkInCustomerId, ensureWalkInCustomer, deleteDelivery, billDeliveries, loadAuditLog,
  uploadProductImage, removeProductImages, productImageUrls, loadCatalogPhotos, sendAppFeedback, loadAppFeedback, loadBusinesses, loadPartnerSales, createPurchaseBill, deletePurchaseBill, isSample, addSampleData, removeSampleData, sampleTrades, removeAppFeedback, isPlatformAdmin, uploadCatalogPhoto, removeCatalogPhoto, applyReferral, appLinks, supportLink, recordPayment, deletePayment, paymentMethods, createCreditNote, loadReferrals, deleteLabourRecord
} = data;
