"""فحص مواعيد إيجارات أفرع العطور وإرسال إشعار تلقائي عبر Telegram أو WhatsApp."""

import calendar
import datetime
import json
import os
import sys
import urllib.parse
import urllib.request
from pathlib import Path


def resolve_data_file() -> Path:
    candidates = [
        Path.cwd() / "data" / "rents_2027.json",
        Path.cwd() / "بيانات" / "rents_2027.json",
    ]
    for p in candidates:
        if p.exists():
            return p
    return candidates[0]


DATA_FILE = resolve_data_file()

DAYS_BEFORE = int(os.environ.get("REMIND_DAYS_BEFORE", "7").strip() or "7")
TEST_SEND = os.environ.get("TEST_SEND", "false").strip().lower() == "true"

WA_PHONE = os.environ.get("WHATSAPP_PHONE", "").strip()
WA_API_KEY = os.environ.get("WHATSAPP_API_KEY", "").strip()

BOT_TOKEN = os.environ.get("TELEGRAM_BOT_TOKEN", "").strip()
CHAT_ID = os.environ.get("TELEGRAM_CHAT_ID", "").strip()


def load_payments():
    if not DATA_FILE.exists():
        print(f"Data file not found: {DATA_FILE}")
        return []
    with open(DATA_FILE, "r", encoding="utf-8") as f:
        return json.load(f)


def parse_date(date_str: str):
    try:
        return datetime.date.fromisoformat(str(date_str).strip())
    except ValueError:
        return None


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
    if not BOT_TOKEN or not CHAT_ID:
        return False
    url = f"https://api.telegram.org/bot{BOT_TOKEN}/sendMessage"
    payload = urllib.parse.urlencode({
        "chat_id": CHAT_ID,
        "text": text,
    }).encode("utf-8")
    req = urllib.request.Request(url, data=payload, method="POST")
    try:
        with urllib.request.urlopen(req, timeout=15) as resp:
            print(f"تم إرسال إشعار Telegram بنجاح (HTTP {resp.status})")
            return True
    except Exception as exc:
        print(f"فشل إرسال إشعار Telegram: {exc}", file=sys.stderr)
        return False


def main():
    tz_damascus = datetime.timezone(datetime.timedelta(hours=3))
    now_damascus = datetime.datetime.now(tz_damascus)
    today = now_damascus.date()

    last_day = calendar.monthrange(today.year, today.month)[1]
    days_left_in_month = last_day - today.day  # 0 = آخر يوم، 6 = قبل 7 أيام
    in_last_7_days = days_left_in_month <= 6

    if not TEST_SEND and not in_last_7_days:
        print(
            f"[{today.isoformat()}] تبقى {days_left_in_month} يوم على نهاية الشهر (خارج آخر 7 أيام). لن يتم الإرسال."
        )
        return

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

        days_until_due = (due - today).days
        if 0 <= days_until_due <= DAYS_BEFORE:
            rem = req_amt - ach_amt
            amt_txt = f"${rem:,.0f}" if req_amt > 0 else "تحديد المبلغ عند التجديد"
            upcoming_lines.append(
                f"• {p.get('branch')} | {due.isoformat()} (باقي {days_until_due} يوم) | {p.get('desc')} | المطلوب: {amt_txt}"
            )

    parts = [f"تذكير إيجارات أفرع العطور ({today.isoformat()} - {now_damascus.strftime('%H:%M')} دمشق)"]
    if TEST_SEND:
        parts.append("رسالة تجريبية: الربط يعمل بنجاح!")
    if in_last_7_days:
        parts.append(f"• تنبيه نهاية الشهر: تبقّى {days_left_in_month} يوم على نهاية الشهر.")
    if upcoming_lines:
        parts.append("الدفعات/التجديدات القادمة:")
        parts.extend(upcoming_lines)
    parts.append("بعد التسديد، حدّث الحالة إلى «تم التسديد» في ملف البيانات لإيقاف التذكير.")

    message = "\n".join(parts)
    print(message)

    sent_any = False
    if BOT_TOKEN and CHAT_ID:
        sent_any = send_telegram(message) or sent_any
    if WA_PHONE and WA_API_KEY:
        sent_any = send_whatsapp(message) or sent_any

    if not (BOT_TOKEN and CHAT_ID) and not (WA_PHONE and WA_API_KEY):
        print("تنبيه: لم يتم ضبط مفاتيح Telegram أو WhatsApp في GitHub Secrets.")
    elif not sent_any:
        sys.exit(1)


if __name__ == "__main__":
    main()
