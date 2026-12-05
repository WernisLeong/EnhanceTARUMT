from datetime import datetime, timezone, timedelta, date, time
from typing import Optional, Union

MYT = timezone(timedelta(hours=8), name='Asia/Kuala_Lumpur')

def myt_now() -> datetime:
    return datetime.now(MYT).replace(tzinfo=None)

def utc_now() -> datetime:
    return myt_now()

def to_myt_str(dt: Optional[Union[datetime, str, date]], fmt: str = '%Y-%m-%d %H:%M:%S') -> Optional[str]:
    if dt is None:
        return None
    if isinstance(dt, str):
        return dt.strip() if dt.strip() else None
    if isinstance(dt, datetime):
        return dt.strftime(fmt)
    if isinstance(dt, date):
        return dt.strftime('%Y-%m-%d')
    return str(dt)

def myt_to_utc_naive(d: Union[date, datetime, str], is_end_of_day: bool = False) -> datetime:
    if isinstance(d, str):
        d = datetime.strptime(d.strip(), '%Y-%m-%d').date()
    elif isinstance(d, datetime):
        d = d.date()
    if isinstance(d, date):
        t = time(23, 59, 59, 999999) if is_end_of_day else time(0, 0, 0)
        return datetime.combine(d, t)
    return d
