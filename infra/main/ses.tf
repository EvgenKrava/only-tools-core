# Sending email from the apps (first user: CarLog reminders, reminders@onlytools.click).
# Cost: no fixed fee, about $0.10-0.16 per 1,000 emails. New accounts start in the SES sandbox, which
# delivers only to verified addresses; production access is requested once in the SES console.
resource "aws_sesv2_email_identity" "main" {
  email_identity = var.domain_name
}

resource "aws_route53_record" "ses_dkim" {
  count   = 3
  zone_id = data.aws_route53_zone.main.zone_id
  name    = "${aws_sesv2_email_identity.main.dkim_signing_attributes[0].tokens[count.index]}._domainkey.${var.domain_name}"
  type    = "CNAME"
  ttl     = 1800
  records = ["${aws_sesv2_email_identity.main.dkim_signing_attributes[0].tokens[count.index]}.dkim.amazonses.com"]
}

# Mail providers expect a DMARC policy from domains that send mail. "none" blocks nothing.
resource "aws_route53_record" "dmarc" {
  zone_id = data.aws_route53_zone.main.zone_id
  name    = "_dmarc.${var.domain_name}"
  type    = "TXT"
  ttl     = 3600
  records = ["v=DMARC1; p=none"]
}

# SES stops writing to an address after a hard bounce or a spam complaint.
resource "aws_sesv2_account_suppression_attributes" "main" {
  suppressed_reasons = ["BOUNCE", "COMPLAINT"]
}
