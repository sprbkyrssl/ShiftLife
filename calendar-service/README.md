# ShiftLife calendar service
Separate Cloudflare Worker. R2 bucket BUCKET, secret SYNC_KEY (32 random bytes in hexadecimal).
Only /calendar/<read-token>.ics exposes calendar data; /manage requires server-only secret.
No client setup credentials, diary or finance data. UTC+05:00 Kazakhstan schedule; rolling 365 days.
No guarantee on iOS refresh interval or delivery. Token rotation/revoke invalidates previous URL.
