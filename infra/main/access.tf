# "Request access" for the invite-only apps: POST /api/access is open to everyone, so it has its own
# Lambda whose role can only write requests and send a notice. Approving happens in the admin API.
# Cost: on-demand DynamoDB, Lambda and a few SNS emails (first 1,000 a month are free) = about $0.
resource "aws_dynamodb_table" "access" {
  name         = "${var.project}-access"
  billing_mode = "PAY_PER_REQUEST"
  hash_key     = "pk"
  range_key    = "sk"
  attribute {
    name = "pk"
    type = "S"
  }
  attribute {
    name = "sk"
    type = "S"
  }
  ttl {
    attribute_name = "ttl"
    enabled        = true
  }
}

# Emails the admins that a request is waiting. Each address must confirm the subscription once.
resource "aws_sns_topic" "access" {
  name = "${var.project}-access-requests"
}

resource "aws_sns_topic_subscription" "access" {
  for_each  = toset(var.admin_emails)
  topic_arn = aws_sns_topic.access.arn
  protocol  = "email"
  endpoint  = each.value
}

resource "aws_cloudwatch_log_group" "access" {
  name              = "/aws/lambda/${var.project}-access"
  retention_in_days = 14
}

resource "aws_iam_role" "access" {
  name               = "${var.project}-access"
  assume_role_policy = data.aws_iam_policy_document.lambda_assume.json
}

data "aws_iam_policy_document" "access" {
  statement {
    actions   = ["logs:CreateLogStream", "logs:PutLogEvents"]
    resources = ["${aws_cloudwatch_log_group.access.arn}:*"]
  }
  statement {
    actions   = ["dynamodb:PutItem", "dynamodb:UpdateItem"]
    resources = [aws_dynamodb_table.access.arn]
  }
  statement {
    actions   = ["sns:Publish"]
    resources = [aws_sns_topic.access.arn]
  }
}

resource "aws_iam_role_policy" "access" {
  role   = aws_iam_role.access.id
  policy = data.aws_iam_policy_document.access.json
}

resource "aws_lambda_function" "access" {
  function_name    = "${var.project}-access"
  role             = aws_iam_role.access.arn
  handler          = "access-public.handler"
  runtime          = "nodejs24.x"
  architectures    = ["arm64"]
  filename         = data.archive_file.api.output_path
  source_code_hash = data.archive_file.api.output_base64sha256
  timeout          = 10
  memory_size      = 256
  environment {
    variables = {
      ACCESS_TABLE = aws_dynamodb_table.access.name
      TOPIC_ARN    = aws_sns_topic.access.arn
      SITE_URL     = "https://${var.domain_name}"
    }
  }
  depends_on = [aws_cloudwatch_log_group.access]
}

resource "aws_apigatewayv2_integration" "access" {
  api_id                 = aws_apigatewayv2_api.main.id
  integration_type       = "AWS_PROXY"
  integration_uri        = aws_lambda_function.access.invoke_arn
  payload_format_version = "2.0"
}

# More specific than "ANY /api/{proxy+}", so only this method and path skip sign-in.
resource "aws_apigatewayv2_route" "access" {
  api_id    = aws_apigatewayv2_api.main.id
  route_key = "POST /api/access"
  target    = "integrations/${aws_apigatewayv2_integration.access.id}"
}

# Visit counter of every site (apps/api/src/visits.ts); same Lambda, it only adds to two numbers.
resource "aws_apigatewayv2_route" "hit" {
  api_id    = aws_apigatewayv2_api.main.id
  route_key = "POST /api/hit"
  target    = "integrations/${aws_apigatewayv2_integration.access.id}"
}

resource "aws_lambda_permission" "access" {
  statement_id  = "AllowApiGateway"
  action        = "lambda:InvokeFunction"
  function_name = aws_lambda_function.access.function_name
  principal     = "apigateway.amazonaws.com"
  source_arn    = "${aws_apigatewayv2_api.main.execution_arn}/*/*"
}

# The admin API reads and settles the requests.
resource "aws_iam_role_policy" "api_access" {
  name = "access-requests"
  role = aws_iam_role.api.id
  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Effect   = "Allow"
      Action   = ["dynamodb:GetItem", "dynamodb:Query", "dynamodb:UpdateItem", "dynamodb:DeleteItem"]
      Resource = aws_dynamodb_table.access.arn
    }]
  })
}
