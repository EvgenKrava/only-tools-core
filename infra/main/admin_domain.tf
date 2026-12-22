# admin.onlytools.click opens the admin panel at onlytools.click/admin.
# A separate distribution that only redirects, so the live site's certificate and distribution stay untouched.
# No fixed cost: CloudFront, ACM and Route 53 alias records are free at this traffic.
locals {
  admin_host = "admin.${var.domain_name}"
}

resource "aws_acm_certificate" "admin" {
  domain_name       = local.admin_host
  validation_method = "DNS"
  lifecycle { create_before_destroy = true }
}

resource "aws_route53_record" "admin_cert_validation" {
  for_each = {
    for dvo in aws_acm_certificate.admin.domain_validation_options : dvo.domain_name => {
      name   = dvo.resource_record_name
      record = dvo.resource_record_value
      type   = dvo.resource_record_type
    }
  }
  zone_id         = data.aws_route53_zone.main.zone_id
  name            = each.value.name
  type            = each.value.type
  records         = [each.value.record]
  ttl             = 300
  allow_overwrite = true
}

resource "aws_acm_certificate_validation" "admin" {
  certificate_arn         = aws_acm_certificate.admin.arn
  validation_record_fqdns = [for r in aws_route53_record.admin_cert_validation : r.fqdn]
}

# / → /admin, /users → /admin/users; the query string is kept. 302, so browsers do not remember it forever.
resource "aws_cloudfront_function" "admin_redirect" {
  name    = "${var.project}-admin-redirect"
  runtime = "cloudfront-js-2.0"
  publish = true
  code    = <<-JS
    function handler(event) {
      var uri = event.request.uri;
      var path = uri === "/admin" || uri.indexOf("/admin/") === 0 ? uri : "/admin" + (uri === "/" ? "" : uri);
      var qs = event.request.querystring;
      var parts = [];
      Object.keys(qs).forEach(function (k) {
        (qs[k].multiValue || [qs[k]]).forEach(function (v) { parts.push(v.value === "" ? k : k + "=" + v.value); });
      });
      return { statusCode: 302, statusDescription: "Found",
        headers: { location: { value: "https://${var.domain_name}" + path + (parts.length ? "?" + parts.join("&") : "") } } };
    }
  JS
}

resource "aws_cloudfront_distribution" "admin" {
  enabled         = true
  is_ipv6_enabled = true
  http_version    = "http2and3"
  comment         = "${var.project} admin redirect"
  price_class     = "PriceClass_100"
  aliases         = [local.admin_host]

  # Never contacted: the function answers every request.
  origin {
    domain_name = var.domain_name
    origin_id   = "site"
    custom_origin_config {
      http_port              = 80
      https_port             = 443
      origin_protocol_policy = "https-only"
      origin_ssl_protocols   = ["TLSv1.2"]
    }
  }

  default_cache_behavior {
    allowed_methods        = ["GET", "HEAD"]
    cached_methods         = ["GET", "HEAD"]
    target_origin_id       = "site"
    viewer_protocol_policy = "redirect-to-https"
    cache_policy_id        = "4135ea2d-6df8-44a3-9df3-4b5a84be39ad" # AWS managed: CachingDisabled
    function_association {
      event_type   = "viewer-request"
      function_arn = aws_cloudfront_function.admin_redirect.arn
    }
  }

  restrictions {
    geo_restriction { restriction_type = "none" }
  }

  viewer_certificate {
    acm_certificate_arn      = aws_acm_certificate_validation.admin.certificate_arn
    ssl_support_method       = "sni-only"
    minimum_protocol_version = "TLSv1.2_2021"
  }
}

resource "aws_route53_record" "admin" {
  for_each = toset(["A", "AAAA"])
  zone_id  = data.aws_route53_zone.main.zone_id
  name     = local.admin_host
  type     = each.key
  alias {
    name                   = aws_cloudfront_distribution.admin.domain_name
    zone_id                = aws_cloudfront_distribution.admin.hosted_zone_id
    evaluate_target_health = false
  }
}
