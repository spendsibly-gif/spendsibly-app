// Accounts allowed to use automatic bank sync (for now, just the owner's).
// Checked by the server too, so editing this in the browser does nothing.
export const BANK_SYNC_EMAILS = ["spendsibly@gmail.com", "maddymcsweeney37@gmail.com"];

export const canUseBankSync = (email) => !!email && BANK_SYNC_EMAILS.includes(email.toLowerCase());
