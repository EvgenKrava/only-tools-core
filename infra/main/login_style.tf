# Look of the sign-in page (auth.onlytools.click): the "Конструктор" colours from only-tools.css, light and dark.
# Managed login has no setting for the font, the text size or the texts, and no Ukrainian or Russian.
# Only values that differ from Cognito's defaults are listed. Colours are RRGGBBAA without "#".
# Included in the Essentials plan, no extra charge.
locals {
  login_modes = {
    lightMode = {
      bg     = "fff8f1ff", surface = "ffffffff", surface2 = "fdf3e8ff"
      ink    = "2a2140ff", ink2 = "4a4163ff", muted = "71698aff"
      line   = "efe4d8ff", line_strong = "e2d4c4ff", focus = "7b5cffff"
      button = "2a2140ff", button_hover = "4a4163ff", on_button = "fff8f1ff"
      link   = "3d2a99ff", link_hover = "2a2140ff"
      good   = "0d6644ff", good_soft = "d9f5e8ff", warn = "8a5200ff", warn_soft = "fff0d6ff", bad = "b3202fff", bad_soft = "ffe1e4ff"
    }
    darkMode = {
      bg     = "17141fff", surface = "221d2eff", surface2 = "342d44ff"
      ink    = "f3eefaff", ink2 = "d3cbe4ff", muted = "a59cbaff"
      line   = "342d44ff", line_strong = "453c58ff", focus = "9a82ffff"
      button = "f3eefaff", button_hover = "d3cbe4ff", on_button = "17141fff"
      link   = "d3c8ffff", link_hover = "f3eefaff"
      good   = "2fd08fff", good_soft = "1c3a35ff", warn = "ffb547ff", warn_soft = "3f3432ff", bad = "ff8a96ff", bad_soft = "45293aff"
    }
  }

  # Google and other outlined buttons share one look.
  login_outline_button = { for m, c in local.login_modes : m => {
    defaults = { backgroundColor = c.surface, borderColor = c.line_strong, textColor = c.ink }
    hover    = { backgroundColor = c.surface2, borderColor = c.line_strong, textColor = c.ink }
    active   = { backgroundColor = c.surface2, borderColor = c.focus, textColor = c.ink }
  } }

  login_settings = {
    categories = {
      form   = { displayGraphics = false } # Cognito's own blue illustrations
      global = { colorSchemeMode = "DYNAMIC" }
    }
    componentClasses = {
      buttons    = { borderRadius = 14 }
      divider    = { for m, c in local.login_modes : m => { borderColor = c.line } }
      focusState = { for m, c in local.login_modes : m => { borderColor = c.focus } }
      input = merge({ borderRadius = 14 }, { for m, c in local.login_modes : m => {
        defaults         = { backgroundColor = c.surface, borderColor = c.line_strong }
        placeholderColor = c.muted
      } })
      inputDescription = { for m, c in local.login_modes : m => { textColor = c.muted } }
      inputLabel       = { for m, c in local.login_modes : m => { textColor = c.ink } }
      link = { for m, c in local.login_modes : m => {
        defaults = { textColor = c.link }
        hover    = { textColor = c.link_hover }
      } }
      dropDown = merge({ borderRadius = 14 }, { for m, c in local.login_modes : m => {
        defaults = { itemBackgroundColor = c.surface }
        hover    = { itemBackgroundColor = c.surface2, itemBorderColor = c.line_strong, itemTextColor = c.ink }
        match    = { itemBackgroundColor = c.surface2, itemTextColor = c.link }
      } })
      optionControls = { for m, c in local.login_modes : m => {
        defaults = { backgroundColor = c.surface, borderColor = c.muted }
        selected = { backgroundColor = c.button, foregroundColor = c.on_button }
      } }
      statusIndicator = { for m, c in local.login_modes : m => {
        error   = { backgroundColor = c.bad_soft, borderColor = c.bad, indicatorColor = c.bad }
        success = { backgroundColor = c.good_soft, borderColor = c.good, indicatorColor = c.good }
        warning = { backgroundColor = c.warn_soft, borderColor = c.warn, indicatorColor = c.warn }
      } }
    }
    components = {
      alert = merge({ borderRadius = 14 }, { for m, c in local.login_modes : m => {
        error = { backgroundColor = c.bad_soft, borderColor = c.bad }
      } })
      form = merge(
        { borderRadius = 24, logo = { enabled = true } },
        # On phones the form fills the whole screen, so it takes the page colour, not the white of a card.
        { for m, c in local.login_modes : m => { backgroundColor = c.bg, borderColor = c.line } },
      )
      idpButton      = { standard = local.login_outline_button }
      pageBackground = { for m, c in local.login_modes : m => { color = c.bg } }
      pageText = { for m, c in local.login_modes : m => {
        headingColor = c.ink, bodyColor = c.ink2, descriptionColor = c.ink2
      } }
      primaryButton = { for m, c in local.login_modes : m => {
        defaults = { backgroundColor = c.button, textColor = c.on_button }
        hover    = { backgroundColor = c.button_hover, textColor = c.on_button }
        active   = { backgroundColor = c.button_hover, textColor = c.on_button }
      } }
      secondaryButton = local.login_outline_button
    }
  }

  # Cognito refuses a logo wider than 4:1, so the logo files have empty space above and below.
  login_assets = [
    { file = "logo-light.svg", category = "FORM_LOGO", color_mode = "LIGHT", extension = "SVG" },
    { file = "logo-dark.svg", category = "FORM_LOGO", color_mode = "DARK", extension = "SVG" },
    { file = "background-light.svg", category = "PAGE_BACKGROUND", color_mode = "LIGHT", extension = "SVG" },
    { file = "background-dark.svg", category = "PAGE_BACKGROUND", color_mode = "DARK", extension = "SVG" },
    { file = "favicon.svg", category = "FAVICON_SVG", color_mode = "DYNAMIC", extension = "SVG" },
    { file = "favicon.ico", category = "FAVICON_ICO", color_mode = "DYNAMIC", extension = "ICO" },
  ]

  # Branding belongs to a client, so every client gets the same style.
  login_clients = merge(
    { for k, c in aws_cognito_user_pool_client.app : k => c.id },
    { core = aws_cognito_user_pool_client.core.id, carlog-chatgpt = aws_cognito_user_pool_client.carlog_chatgpt.id },
  )
}

resource "aws_cognito_managed_login_branding" "app" {
  for_each     = local.login_clients
  user_pool_id = aws_cognito_user_pool.main.id
  client_id    = each.value
  settings     = jsonencode(local.login_settings)
  dynamic "asset" {
    for_each = local.login_assets
    content {
      bytes      = filebase64("${path.module}/login/${asset.value.file}")
      category   = asset.value.category
      color_mode = asset.value.color_mode
      extension  = asset.value.extension
    }
  }
}

moved {
  from = aws_cognito_managed_login_branding.core
  to   = aws_cognito_managed_login_branding.app["core"]
}
moved {
  from = aws_cognito_managed_login_branding.carlog_chatgpt
  to   = aws_cognito_managed_login_branding.app["carlog-chatgpt"]
}
