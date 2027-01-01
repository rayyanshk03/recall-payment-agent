// Corrects a customer's details and their bill. Only what the owner changed is sent.
import { openInvoice, rupees } from './advice.js'
import { t } from './i18n.js'

export default function EditCustomer({ customer, onSave, onClose }) {
  const bill = openInvoice(customer) ?? customer.invoices.at(-1)
  const submit = (e) => {
    e.preventDefault()
    const f = Object.fromEntries(new FormData(e.target))
    const set = {}
    for (const key of ['name', 'business', 'phone']) if (f[key].trim() !== (customer[key] ?? '')) set[key] = f[key].trim()
    const change = {}
    if (bill && Number(f.amount) !== bill.amount) change.amount = Number(f.amount)
    if (bill && f.dueDate !== bill.due_date) change.due_date = f.dueDate
    onSave(set, Object.keys(change).length ? { id: bill.id, ...change } : undefined)
  }
  return (
    <form className="panel form full" onSubmit={submit}>
      <h3>{t('Edit details')}</h3>
      <label>{t('Customer name')}<input name="name" required maxLength="80" pattern=".*\S.*" defaultValue={customer.name} autoFocus /></label>
      <label>{t('Business name')}<input name="business" required maxLength="120" pattern=".*\S.*" defaultValue={customer.business} /></label>
      <label>{t('WhatsApp number (optional)')}<input name="phone" type="tel" pattern="[0-9+ \-]{10,16}" defaultValue={customer.phone} /></label>
      {bill && (
        <>
          <label>{t('Full amount of bill {bill} (₹)', { bill: bill.id })}<input name="amount" type="number" min={Math.max(bill.paid, 1)} step="any" required defaultValue={bill.amount} /></label>
          {bill.paid > 0 && <small>{t('{amount} of this is already paid. To record a new payment, use the Action tab.', { amount: rupees(bill.paid) })}</small>}
          <label>{t('Due date')}<input name="dueDate" type="date" required defaultValue={bill.due_date} /></label>
        </>
      )}
      <div className="actions">
        <button className="primary">{t('Save changes')}</button>
        <button type="button" className="secondary" onClick={onClose}>{t('Cancel')}</button>
      </div>
    </form>
  )
}
