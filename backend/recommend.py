"""Turns a model's answer into advice the owner can trust."""
import re
import unicodedata
from datetime import date


def confidence(customer):
    """Based on how much has actually happened, not on how sure a model sounds."""
    outcomes = sum(e.type in ("payment", "broken_promise") for e in customer.events)
    level = "low" if outcomes < 2 else "medium" if outcomes < 5 else "high"
    return level, f"{outcomes} payment or missed-promise record{'' if outcomes == 1 else 's'}"


MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"]
# The start of each month's name, with the spellings people use.
HINDI_MONTHS = ["जनवरी", "फ\u093c?रवरी", "मार्च", "अप्रैल", "मई", "जून", "जुलाई", "अगस्त", "सित(?:ं|म्)बर", "अक्(?:टू|तू)बर", "नव(?:ं|म्)बर", "दिस(?:ं|म्)बर"]
HINDI_DEADLINE = re.compile(rf"(\d{{1,2}})\s*({'|'.join(HINDI_MONTHS)})(?:\s+\d{{4}})?\s*(?:तक|से पहले|के पहले|के अंदर)")
DAY = r"(\d{1,2})(?:st|nd|rd|th)?\s+(" + "|".join(MONTHS) + r")[a-z]*"
# A date to pay by, in English or Hinglish. "Due 10 December" may be past, so it is not matched.
DEADLINE = re.compile(rf"\b(?:by|before|until|till)\s+{DAY}|\b{DAY}(?:\s+\d{{4}})?\s+(?:tak|se pehle)\b", re.I)
CLAIM = re.compile(
    r"\b(?:attached|enclosed)\b|\b(?:i|we)(?:['’]ve| have)\s+(?:just\s+|already\s+)?(?:sent|emailed|shared|forwarded)\b"
    r"|\bbhej(?:a|i)? (?:gaya|gayi|diya|di|chuke|chuka|chuki)\b"
    r"|संलग्न|भेज(?:ा|ी|े)? (?:गया|गयी|गई|गए|दिया|दिए|दी|चुके|चुका|चुकी)(?![\u0900-\u097f])"
    r"|(?<!आपने )भेज(?:ा|ी|े) (?:है|हैं|था|थी|थे)(?![\u0900-\u097f])", re.I
)
# "छूट गया" means it was missed, not that money is taken off.
DISCOUNT = re.compile(r"\bdiscount|\d\s*% (?:off|less|kam)|\bwaive|छूट(?!\s*(?:गय|गई|जा))|डिस्काउंट|रियायत|\d\s*(?:%|प्रतिशत|फ\u093c?ीसदी)\s*कम", re.I)


def in_hindi(text):
    """True when most of the words are in Hindi letters. Names, bill numbers and words like UPI may stay in English."""
    return len(re.findall(r"[\u0900-\u097f]+", text)) > len(re.findall(r"[A-Za-z]+", text))


def hindi_greeting(message):
    """A model often writes "Namaste Ramesh ji" above a message that is otherwise in Hindi letters."""
    return re.sub(r"\bji\b", "जी", re.sub(r"\bnamaste\b", "नमस्ते", message, flags=re.I), flags=re.I)


def deadlines(message):
    """Every day to pay by: the words, the day and the number of the month."""
    # "21 December तक" mixes the two.
    for match in DEADLINE.finditer(message.replace("तक", "tak").replace("से पहले", "se pehle")):
        day, month = [g for g in match.groups() if g]
        yield match.group(0), int(day), MONTHS.index(month.lower()) + 1
    for match in HINDI_DEADLINE.finditer(message):
        yield match.group(0), int(match[1]), next(n for n, name in enumerate(HINDI_MONTHS, 1) if re.fullmatch(name, match[2]))


def problem(message, today):
    """Why this message must not be sent, or None. Checked in code because a model gets these wrong."""
    message = unicodedata.normalize("NFC", message)  # ज़ and similar letters can be written in two ways
    for words, day, month in deadlines(message):
        try:
            when = date(today.year, month, day)
        except ValueError:
            return f"{words} is not a real date."
        # "5 January" said in December is next month, not eleven months ago.
        if 0 < (today - when).days < 180:
            return f"The message asks for money by a day that has passed ({words}). Today is {today}."
    if CLAIM.search(message):
        return "The message says something was sent or attached. Nothing was: offer to send it instead."
    return None


def best_lesson(lessons, due_date, today):
    """The approach that has worked most for a customer with no results yet. Counted, so not left to a model.

    The two situations are worded as in frontend/src/lessons.js. Calls are left out: this is for a message."""
    situation = "Before the bill is due" if due_date >= today else "Late, no promise missed"
    found = []
    for text in lessons:
        match = re.match(rf"{situation}: (.+) led to payment (\d+) of (\d+) times", text)
        if match and int(match[2]) >= 2 and not re.search(r"\bcall\b", match[1], re.I):
            found.append((-int(match[2]) / int(match[3]), -int(match[2]), text))
    return [min(found)[2]] if found else []


def draft_problem(message, today):
    """A draft for a real customer may not give money away either: discounts are the owner's decision."""
    if DISCOUNT.search(unicodedata.normalize("NFC", message)):
        return "The message offers a discount. Only the owner can decide that: leave it out."
    return problem(message, today)


def broken_days(records, today):
    """Promised days that have passed, read from Hindsight's records of a customer who has paid nothing."""
    found = {date.fromisoformat(d) for text in records for d in re.findall(r"^Promised date: (\d{4}-\d{2}-\d{2})$", text, re.M)}
    return sorted(day for day in found if day < today)


def names_a_day(message, days):
    return any(
        re.search(rf"\b{d.day}(?:st|nd|rd|th)?\s+{MONTHS[d.month - 1]}|\b{d:%A}\b", message, re.I) for d in days
    )


def signed_by_shop(message, customer_business, shop_name):
    """A model sometimes signs with the customer's own shop. Put the right name there, or none."""
    ending = re.compile(rf"[\s,.\-]*{re.escape(customer_business)}[\s.]*$", re.I)
    return ending.sub(f", {shop_name}" if shop_name else "", message)


def checked(advice, balance, today):
    """Keep the text; drop any number or date that cannot be right."""
    result = {key: str(advice[key]).strip() for key in ("title", "message", "reason")}
    # "Regards, [Your Name]" must never reach a customer.
    result["message"] = re.sub(r"\s*(?:(?:best |warm |kind )?regards|thanks|sincerely)?,?\s*\[[^\]]*\]", "", result["message"], flags=re.I).strip()
    if not all(result.values()):
        raise ValueError("empty advice")
    if fault := draft_problem(result["message"], today):
        raise ValueError(fault)
    if advice.get("strategy"):
        result["strategy"] = advice["strategy"]
    amount = advice.get("amount")
    result["amount"] = amount if isinstance(amount, (int, float)) and 0 < amount <= balance else None
    try:
        follow_up = date.fromisoformat(str(advice.get("follow_up_date")))
        result["follow_up_date"] = str(follow_up) if follow_up > today else None
    except ValueError:
        result["follow_up_date"] = None
    return result
