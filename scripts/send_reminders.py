"""فحص مواعيد إيجارات أفرع العطور وإرسال إشعار تلقائي عبر Telegram أو WhatsApp (CallMeBot)."""

import calendar
import datetime
import json
import os
import re
import sys
import urllib.parse
import urllib.request
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent
DATA_FILE = BASE_DIR / "data" / "rents_2027.json"

DAYS_BEFORE = int(os.environ.get("REMIND_DAYS_BEFORE", "5"))
TEST_SEND = os.environ.get("TEST_SEND", "false").strip().lower() == "true"

# Supabase (اختياري — عند إضافته يقرأ البوت البيانات الحية مباشرةً)
SUPABASE_URL = os.environ.get("SUPABASE_URL", "").strip().rstrip("/")
SUPABASE_ANON_KEY = os.environ.get("SUPABASE_ANON_KEY", "").strip()

# WhatsApp (CallMeBot)
WA_PHONE = os.environ.get("WHATSAPP_PHONE", "").strip()
WA_API_KEY = os.environ.get("WHATSAPP_API_KEY", "").strip()

# Telegram (يدعم رقم واحد أو عدة أرقام مفصولة بفاصلة: id1,id2)
BOT_TOKEN = os.environ.get("TELEGRAM_BOT_TOKEN", "").strip()
CHAT_ID = os.environ.get("TELEGRAM_CHAT_ID", "").strip()


def load_payments():
    if SUPABASE_URL and SUPABASE_ANON_KEY:
        endpoint = f"{SUPABASE_URL}/rest/v1/rents_2027?select=id,branch,date,desc,required,achieved,status,note&order=date.asc,id.asc"
        req = urllib.request.Request(
            endpoint,
            headers={
                "apikey": SUPABASE_ANON_KEY,
                "Authorization": f"Bearer {SUPABASE_ANON_KEY}",
                "Accept": "application/json",
            },
        )
        try:
            with urllib.request.urlopen(req, timeout=20) as resp:
                data = json.loads(resp.read().decode("utf-8"))
                if isinstance(data, list):
                    print(f"تم جلب {len(data)} دفعة مباشرةً من Supabase.")
                    return data
        except Exception as exc:
            print(f"تحذير: تعذّر جلب البيانات من Supabase ({exc}) — سيتم استخدام data/rents_2027.json.", file=sys.stderr)

    if not DATA_FILE.exists():
        print(f"Data file not found: {DATA_FILE}")
        return []
    with open(DATA_FILE, "r", encoding="utf-8") as f:
        return json.load(f)


def is_end_of_month_window(today: datetime.date, days_before: int) -> bool:
    last_day = calendar.monthrange(today.year, today.month)[1]
    return (last_day - today.day) < days_before


def parse_date(date_str: str):
    try:
        return datetime.date.fromisoformat(str(date_str).strip())
    except ValueError:
        return None


def parse_chat_ids(raw_ids: str) -> list[str]:
    if not raw_ids:
        return []
    seen = set()
    result = []
    for item in re.split(r"[,;\s]+", raw_ids):
        cid = item.strip()
        if cid and cid not in seen:
            seen.add(cid)
            result.append(cid)
    return result


def send_whatsapp(text: str) -> bool:
    if not WA_PHONE or not WA_API_KEY:
        return False
    phone = WA_PHONE.replace(" ", "").replace("-", "")
    params = urllib.parse.urlencode({
        "phone": phone,
        "text": text,
        "apikey": WA_API_KEY,
    })
    url = f"https://api.callmebot.com/whatsapp.php?{params}"
    try:
        with urllib.request.urlopen(url, timeout=20) as resp:
            print(f"تم إرسال إشعار WhatsApp بنجاح (HTTP {resp.status})")
            return True
    except Exception as exc:
        print(f"فشل إرسال إشعار WhatsApp: {exc}", file=sys.stderr)
        return False


def send_telegram(text: str) -> bool:
    chat_ids = parse_chat_ids(CHAT_ID)
    if not BOT_TOKEN or not chat_ids:
        return False

    url = f"https://api.telegram.org/bot{BOT_TOKEN}/sendMessage"
    any_sent = False
    for cid in chat_ids:
        payload = urllib.parse.urlencode({
            "chat_id": cid,
            "text": text,
        }).encode("utf-8")
        req = urllib.request.Request(url, data=payload, method="POST")
        try:
            with urllib.request.urlopen(req, timeout=15) as resp:
                print(f"تم إرسال إشعار Telegram بنجاح إلى {cid} (HTTP {resp.status})")
                any_sent = True
        except Exception as exc:
            print(f"فشل إرسال إشعار Telegram إلى {cid}: {exc}", file=sys.stderr)
    return any_sent


def main():
    tz_damascus = datetime.timezone(datetime.timedelta(hours=3))
    today = datetime.datetime.now(tz_damascus).date()
    payments = load_payments()

    upcoming_lines = []
    for p in payments:
        status = str(p.get("status", "")).strip()
        req_amt = float(p.get("required") or 0)
        ach_amt = float(p.get("achieved") or 0)
        if status == "تم التسديد" or (req_amt > 0 and ach_amt >= req_amt):
            continue

        due = parse_date(p.get("date", ""))
        if not due:
            continue

        days_left = (due - today).days
        if 0 <= days_left <= DAYS_BEFORE:
            rem = req_amt - ach_amt
            amt_txt = f"${rem:,.0f}" if req_amt > 0 else "تحديد المبلغ عند التجديد"
            upcoming_lines.append(
                f"• {p.get('branch')} | {due.isoformat()} (باقي {days_left} يوم) | {p.get('desc')} | المطلوب: {amt_txt}"
            )

    eom_alert = is_end_of_month_window(today, DAYS_BEFORE)
    if not TEST_SEND and not upcoming_lines and not eom_alert:
        print(f"[{today.isoformat()}] لا توجد استحقاقات قريبة خلال {DAYS_BEFORE} أيام ولسنا في آخر {DAYS_BEFORE} أيام من الشهر.")
        return

    parts = [f"تذكير إيجارات أفرع العطور ({today.isoformat()})"]
    if TEST_SEND and not upcoming_lines and not eom_alert:
        parts.append("رسالة تجريبية: الربط يعمل بنجاح!")
    if eom_alert:
        last_day = calendar.monthrange(today.year, today.month)[1]
        parts.append(f"• تنبيه نهاية الشهر: تبقّى {last_day - today.day} يوم على نهاية الشهر الميلادي.")
    if upcoming_lines:
        parts.append("الدفعات/التجديدات القادمة:")
        parts.extend(upcoming_lines)
    parts.append("بعد التسديد، حدّث الحالة إلى «تم التسديد» في لوحة المتابعة لإيقاف التذكير لهذه الدفعة.")

    message = "\n".join(parts)
    print(message)

    sent_any = False
    if WA_PHONE and WA_API_KEY:
        sent_any = send_whatsapp(message) or sent_any
    if BOT_TOKEN and parse_chat_ids(CHAT_ID):
        sent_any = send_telegram(message) or sent_any

    if not (WA_PHONE and WA_API_KEY) and not (BOT_TOKEN and parse_chat_ids(CHAT_ID)):
        print("تنبيه: لم يتم ضبط مفاتيح WhatsApp أو Telegram في GitHub Secrets بعد — تم عرض الرسالة في السجل فقط.")
    elif not sent_any:
        sys.exit(1)


if __name__ == "__main__":
    main()
