# The blog: posts are written in the admin panel, kept in DynamoDB and turned into pages by one small Lambda behind
# CloudFront (web.tf). Cost: on-demand DynamoDB and a few Lambda calls a day = about $0.
resource "aws_dynamodb_table" "posts" {
  name                        = "${var.project}-posts"
  billing_mode                = "PAY_PER_REQUEST"
  hash_key                    = "pk"
  deletion_protection_enabled = true
  attribute {
    name = "pk"
    type = "S"
  }
  # The posts exist only here. Copies for 35 days, $0.20 per GB a month: a fraction of a cent for a blog.
  point_in_time_recovery { enabled = true }
}

resource "aws_cloudwatch_log_group" "blog" {
  name              = "/aws/lambda/${var.project}-blog"
  retention_in_days = 14
}

resource "aws_iam_role" "blog" {
  name               = "${var.project}-blog"
  assume_role_policy = data.aws_iam_policy_document.lambda_assume.json
}

resource "aws_iam_role_policy" "blog" {
  role = aws_iam_role.blog.id
  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [
      { Effect = "Allow", Action = ["logs:CreateLogStream", "logs:PutLogEvents"], Resource = "${aws_cloudwatch_log_group.blog.arn}:*" },
      { Effect = "Allow", Action = ["dynamodb:GetItem", "dynamodb:Scan"], Resource = aws_dynamodb_table.posts.arn },
    ]
  })
}

resource "aws_lambda_function" "blog" {
  function_name    = "${var.project}-blog"
  role             = aws_iam_role.blog.arn
  handler          = "blog-public.handler"
  runtime          = "nodejs24.x"
  architectures    = ["arm64"]
  filename         = data.archive_file.api.output_path
  source_code_hash = data.archive_file.api.output_base64sha256
  timeout          = 10
  memory_size      = 512
  environment {
    variables = { POSTS_TABLE = aws_dynamodb_table.posts.name }
  }
  depends_on = [aws_cloudwatch_log_group.blog]
}

resource "aws_apigatewayv2_integration" "blog" {
  api_id                 = aws_apigatewayv2_api.main.id
  integration_type       = "AWS_PROXY"
  integration_uri        = aws_lambda_function.blog.invoke_arn
  payload_format_version = "2.0"
}

# CloudFront turns /blog into /blog/index.html, so {proxy+} covers the list too.
resource "aws_apigatewayv2_route" "blog" {
  for_each  = toset(["/blog", "/uk/blog", "/ru/blog"])
  api_id    = aws_apigatewayv2_api.main.id
  route_key = "ANY ${each.key}/{proxy+}"
  target    = "integrations/${aws_apigatewayv2_integration.blog.id}"
}

resource "aws_lambda_permission" "blog" {
  statement_id  = "AllowApiGateway"
  action        = "lambda:InvokeFunction"
  function_name = aws_lambda_function.blog.function_name
  principal     = "apigateway.amazonaws.com"
  source_arn    = "${aws_apigatewayv2_api.main.execution_arn}/*/*"
}
