// Corrects a customer's details and their bill. Only what the owner changed is sent.
import { openInvoice, rupees } from './advice.js'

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
      <h3>Edit details</h3>
      <label>Customer name<input name="name" required maxLength="80" pattern=".*\S.*" defaultValue={customer.name} autoFocus /></label>
      <label>Business name<input name="business" required maxLength="120" pattern=".*\S.*" defaultValue={customer.business} /></label>
      <label>WhatsApp number (optional)<input name="phone" type="tel" pattern="[0-9+ \-]{10,16}" defaultValue={customer.phone} /></label>
      {bill && (
        <>
          <label>Full amount of bill {bill.id} (₹)<input name="amount" type="number" min={Math.max(bill.paid, 1)} step="any" required defaultValue={bill.amount} /></label>
          {bill.paid > 0 && <small>{rupees(bill.paid)} of this is already paid. To record a new payment, use the Action tab.</small>}
          <label>Due date<input name="dueDate" type="date" required defaultValue={bill.due_date} /></label>
        </>
      )}
      <div className="actions">
        <button className="primary">Save changes</button>
        <button type="button" className="secondary" onClick={onClose}>Cancel</button>
      </div>
    </form>
  )
}
