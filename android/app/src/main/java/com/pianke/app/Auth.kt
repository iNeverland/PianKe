package com.pianke.app

import androidx.activity.ComponentActivity
import androidx.activity.compose.BackHandler
import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.slideInHorizontally
import androidx.compose.animation.slideOutHorizontally
import androidx.compose.animation.togetherWith
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.CubicBezierEasing
import androidx.compose.animation.core.Easing
import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.animate
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.detectHorizontalDragGestures
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.Text
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.SideEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.geometry.RoundRect
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.ColorFilter
import androidx.compose.ui.graphics.ColorMatrix
import androidx.compose.ui.graphics.Outline
import androidx.compose.ui.graphics.Shape
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.graphics.TransformOrigin
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.graphics.lerp
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.onClick
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.Density
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.core.view.WindowCompat
import coil.compose.AsyncImage
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import java.io.File
import kotlin.math.PI
import kotlin.math.pow
import kotlin.math.roundToInt
import kotlin.math.sin

private val AuthInk = Color(0xFF242426)
private val AuthBody = Color(0xFF424247)
private val AuthPlaceholder = Color(0xFF58585E)
private val AuthAccent = Color(0xFF9C3100)
private val AuthPrimary = Color(0xFFFF4F00)
private val AuthTint = Color(0xFFFFECE4)
private val AuthArtworkBase = Color(0xFFF7F7F8)
private val authSurface @Composable get() = if (cinemaDark) AuthArtworkBase else PageLight
private val AuthWarm = Color(0xFFF8D9CB)
private val AuthSheetSurface = Color(0xFFEFEFF1)
private val AuthHandle = Color(0xFF777780)
private val AuthWhite = Color.White
private val AuthStartBackground = Color(0xFF0A0A12)
private val AuthShape = RoundedCornerShape(16.dp)
// The header PNG fades to an opaque #F7F7F8. Match its edge to the page.
private val AuthBackdropFilter = ColorFilter.colorMatrix(ColorMatrix().apply {
    setToScale(PageLight.red / AuthArtworkBase.red, PageLight.green / AuthArtworkBase.green,
        PageLight.blue / AuthArtworkBase.blue, 1f)
})
private val EmailPattern = Regex("^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$")

private enum class AuthStep { Welcome, Login, Register, Forgot, Reset, RegisterDone, PasswordDone }
private enum class AuthMorph { Idle, Opening, Closing }
private val AuthStep.depth: Int
    get() = when (this) {
        AuthStep.Welcome, AuthStep.Login -> 0
        AuthStep.Register, AuthStep.Forgot -> 1
        AuthStep.RegisterDone, AuthStep.Reset -> 2
        AuthStep.PasswordDone -> 3
    }

private const val AuthOpenEnd = 1620f
private const val AuthCloseDuration = 890f

// The opening choreography follows Pianke.html's native prototype timings.
private val AuthSlideEasing = CubicBezierEasing(.42f, .02f, .23f, 1f)
private val AuthRiseEasing = CubicBezierEasing(.52f, 0f, .18f, 1f)
private val AuthWidenEasing = CubicBezierEasing(.45f, 0f, .2f, 1f)
private val AuthRetreatEasing = Easing { u -> 1f - (1f - u).pow(4) }
private fun authPhase(value: Float, start: Float, end: Float) = ((value - start) / (end - start)).coerceIn(0f, 1f)
private fun authSmooth(value: Float) = value * value * (3f - 2f * value)
private fun authOutQuart(value: Float) = 1f - (1f - value).pow(4)

private data class AuthEntryReveal(val alpha: Float, val shift: Float, val scale: Float)

private fun authEntryReveal(time: Float, at: Float, dy: Float = 20f, scales: Boolean = false): AuthEntryReveal {
    val eased = authOutQuart(authPhase(time, at, at + 460f))
    val alpha = authSmooth(authPhase(time, at, at + if (dy != 0f) 310f else 220f))
    return AuthEntryReveal(alpha, dy * (1f - eased), if (scales) 1f - .035f * (1f - eased) else 1f)
}

private fun Modifier.authEntry(time: Float, at: Float, dy: Float = 20f, scales: Boolean = false): Modifier {
    val reveal = authEntryReveal(time, at, dy, scales)
    return graphicsLayer {
        alpha = reveal.alpha
        translationY = reveal.shift.dp.toPx()
        if (scales) {
            scaleX = reveal.scale
            scaleY = reveal.scale
        }
    }
}

private class AuthMorphShape(
    private val left: Float,
    private val top: Float,
    private val right: Float,
    private val bottom: Float,
    private val radius: Float
) : Shape {
    override fun createOutline(size: Size, layoutDirection: LayoutDirection, density: Density): Outline {
        val l = left.coerceIn(0f, size.width)
        val t = top.coerceIn(0f, size.height)
        val r = right.coerceIn(l, size.width)
        val b = bottom.coerceIn(t, size.height)
        if (r - l <= .01f || b - t <= .01f) return Outline.Rectangle(Rect.Zero)
        return Outline.Rounded(RoundRect(Rect(l, t, r, b), CornerRadius(radius, radius)))
    }
}

private data class AuthAvatar(val key: String, val name: String, val art: Int)

private val authAvatars = listOf(
    AuthAvatar("mint", "薄荷猫耳", R.drawable.auth_avatar_mint),
    AuthAvatar("berry", "莓果贝雷", R.drawable.auth_avatar_berry),
    AuthAvatar("star", "星夜耳机", R.drawable.auth_avatar_star),
    AuthAvatar("lemon", "柠檬爆米花", R.drawable.auth_avatar_lemon),
    AuthAvatar("lilac", "丁香巫师", R.drawable.auth_avatar_lilac),
    AuthAvatar("coral", "珊瑚棒球", R.drawable.auth_avatar_coral),
    AuthAvatar("sky", "晴空宇航", R.drawable.auth_avatar_sky),
    AuthAvatar("lime", "青柠小恐龙", R.drawable.auth_avatar_lime)
)

internal fun authAvatarResource(key: String): Int? = when (key) {
    "default" -> R.drawable.auth_avatar_default
    "mint" -> R.drawable.auth_avatar_mint
    "berry" -> R.drawable.auth_avatar_berry
    "star" -> R.drawable.auth_avatar_star
    "lemon" -> R.drawable.auth_avatar_lemon
    "lilac" -> R.drawable.auth_avatar_lilac
    "coral" -> R.drawable.auth_avatar_coral
    "sky" -> R.drawable.auth_avatar_sky
    "lime" -> R.drawable.auth_avatar_lime
    else -> null
}

private fun validEmail(value: String) = EmailPattern.matches(value.trim())

/**
 * The complete email account journey from the PianKe design system.
 * It sits on the existing "登录" route so all previous sign-in entry points open it.
 */
@Composable
fun AuthFlow(vm: PianKe) {
    var pageName by rememberSaveable { mutableStateOf(AuthStep.Welcome.name) }
    val page = AuthStep.valueOf(pageName)
    val focus = LocalFocusManager.current
    val view = LocalView.current

    var loginEmail by rememberSaveable { mutableStateOf("") }
    var loginPassword by remember { mutableStateOf("") }
    var registerName by rememberSaveable { mutableStateOf("") }
    var registerEmail by rememberSaveable { mutableStateOf("") }
    var registerCode by rememberSaveable { mutableStateOf("") }
    var registerPassword by remember { mutableStateOf("") }
    var registerAvatar by rememberSaveable { mutableStateOf("default") }
    var registerAvatarPath by rememberSaveable { mutableStateOf("") }
    var resetEmail by rememberSaveable { mutableStateOf("") }
    var resetCode by rememberSaveable { mutableStateOf("") }
    var resetPassword by remember { mutableStateOf("") }
    var resetConfirm by remember { mutableStateOf("") }
    var registerCooldown by rememberSaveable { mutableIntStateOf(0) }
    var resetCooldown by rememberSaveable { mutableIntStateOf(0) }
    var busyAction by remember { mutableStateOf("") }
    var avatarSheet by rememberSaveable { mutableStateOf(false) }
    val scope = rememberCoroutineScope()
    val timeline = remember { Animatable(0f) }
    var morphMode by remember { mutableStateOf(AuthMorph.Idle) }
    var openingStart by remember { mutableFloatStateOf(0f) }
    var openingAuto by remember { mutableStateOf(false) }
    val openingSlideMs = if (openingAuto) 635f else maxOf(0f, 190f * (1f - openingStart) / .16f)
    val openingTotalMs = openingSlideMs + AuthOpenEnd
    val pickCustomAvatar = photoPicker(vm, AVATAR_LIMIT) { path ->
        registerAvatar = "custom"
        registerAvatarPath = path
        avatarSheet = false
    }

    fun go(next: AuthStep) {
        if (morphMode != AuthMorph.Idle) return
        focus.clearFocus()
        avatarSheet = false
        pageName = next.name
    }

    fun openFrom(progress: Float, auto: Boolean) {
        if (morphMode != AuthMorph.Idle || page != AuthStep.Welcome) return
        focus.clearFocus()
        openingStart = progress.coerceIn(0f, 1f)
        openingAuto = auto
        morphMode = AuthMorph.Opening
        val slide = if (auto) 635f else maxOf(0f, 190f * (1f - openingStart) / .16f)
        val total = slide + AuthOpenEnd
        scope.launch {
            timeline.snapTo(0f)
            timeline.animateTo(1f, tween(durationMillis = total.roundToInt().coerceAtLeast(1), easing = LinearEasing))
            pageName = AuthStep.Login.name
            morphMode = AuthMorph.Idle
        }
    }

    fun closeToWelcome() {
        if (morphMode != AuthMorph.Idle || page != AuthStep.Login) return
        focus.clearFocus()
        morphMode = AuthMorph.Closing
        scope.launch {
            timeline.snapTo(0f)
            timeline.animateTo(1f, tween(durationMillis = AuthCloseDuration.roundToInt(), easing = LinearEasing))
            pageName = AuthStep.Welcome.name
            morphMode = AuthMorph.Idle
        }
    }

    fun sendRegisterCode() {
        val email = registerEmail.trim()
        if (!validEmail(email)) {
            vm.message("请输入有效的邮箱地址")
            return
        }
        if (vm.busy || busyAction.isNotEmpty()) return
        busyAction = "send-register"
        vm.task({
            auth("send-register-code", mapOf("email" to email))
        }, done = {
            busyAction = ""
            registerCooldown = 30
            vm.message("验证码已发送，请查收邮箱")
        }, failed = { busyAction = "" })
    }

    fun sendResetCode() {
        val email = resetEmail.trim()
        if (!validEmail(email)) {
            vm.message("请输入有效的邮箱地址")
            return
        }
        if (vm.busy || busyAction.isNotEmpty()) return
        busyAction = "send-reset"
        vm.task({
            auth("send-password-reset-code", mapOf("email" to email))
        }, done = {
            busyAction = ""
            resetCooldown = 30
            vm.message("如该邮箱已注册，验证码将发送至邮箱")
        }, failed = { busyAction = "" })
    }

    fun submitRegister() {
        val email = registerEmail.trim()
        val nickname = registerName.trim()
        when {
            nickname.isBlank() -> vm.message("请输入昵称")
            !validEmail(email) -> vm.message("请输入有效的邮箱地址")
            registerCode.length != 6 -> vm.message("请输入 6 位邮箱验证码")
            registerPassword.length < 8 -> vm.message("密码至少需要 8 位")
            else -> if (!vm.busy && busyAction.isEmpty()) {
                focus.clearFocus()
                busyAction = "register"
                vm.task({
                    auth("register", mapOf(
                        "email" to email,
                        "password" to registerPassword,
                        "code" to registerCode.trim(),
                        "displayName" to nickname
                    ))
                }, done = {
                    busyAction = ""
                    if (registerAvatar != "default") {
                        val source = if (registerAvatar == "custom") registerAvatarPath else registerAvatar
                        if (source.isNotBlank()) vm.rememberPendingAvatar(email, source)
                    }
                    loginEmail = email
                    loginPassword = ""
                    registerPassword = ""
                    go(AuthStep.RegisterDone)
                }, failed = { busyAction = "" })
            }
        }
    }

    fun submitReset() {
        when {
            resetPassword.length < 8 -> vm.message("密码至少需要 8 位")
            resetPassword != resetConfirm -> vm.message("两次输入的新密码不一致")
            else -> if (!vm.busy && busyAction.isEmpty()) {
                focus.clearFocus()
                busyAction = "reset"
                val email = resetEmail.trim()
                vm.task({
                    auth("reset-password", mapOf(
                        "email" to email,
                        "password" to resetPassword,
                        "code" to resetCode.trim()
                    ))
                }, done = {
                    busyAction = ""
                    loginEmail = email
                    loginPassword = ""
                    resetPassword = ""
                    resetConfirm = ""
                    go(AuthStep.PasswordDone)
                }, failed = { busyAction = "" })
            }
        }
    }

    LaunchedEffect(registerCooldown) {
        if (registerCooldown > 0) {
            delay(1000)
            registerCooldown -= 1
        }
    }
    LaunchedEffect(resetCooldown) {
        if (resetCooldown > 0) {
            delay(1000)
            resetCooldown -= 1
        }
    }
    LaunchedEffect(page, avatarSheet) {
        if (page != AuthStep.Register) avatarSheet = false
    }

    BackHandler(enabled = page != AuthStep.Welcome || vm.stack.isNotEmpty() || morphMode != AuthMorph.Idle) {
        if (morphMode == AuthMorph.Idle) {
            when {
                avatarSheet -> avatarSheet = false
                page == AuthStep.Welcome -> vm.back()
                page == AuthStep.Login -> closeToWelcome()
                page == AuthStep.Register -> go(AuthStep.Login)
                page == AuthStep.Forgot -> go(AuthStep.Login)
                page == AuthStep.Reset -> go(AuthStep.Forgot)
                page == AuthStep.RegisterDone || page == AuthStep.PasswordDone -> go(AuthStep.Login)
                else -> go(AuthStep.Login)
            }
        }
    }

    // The welcome poster is dark; the light auth pages use dark status/navigation icons.
    val openDarkAt = ((timeline.value * openingTotalMs) - openingSlideMs).coerceAtLeast(0f)
    val closeTime = AuthOpenEnd * (1f - authPhase(timeline.value, 0f, .75f))
    val darkIcons = when (morphMode) {
        AuthMorph.Opening -> openDarkAt >= 560f
        AuthMorph.Closing -> closeTime >= 560f
        AuthMorph.Idle -> page != AuthStep.Welcome
    }
    SideEffect {
        val activity = view.context as? ComponentActivity
        if (activity != null) {
            val controller = WindowCompat.getInsetsController(activity.window, view)
            controller.isAppearanceLightStatusBars = darkIcons
            controller.isAppearanceLightNavigationBars = darkIcons
        }
    }

    Box(Modifier.fillMaxSize()) {
        if (morphMode == AuthMorph.Opening) {
            val elapsed = timeline.value * openingTotalMs
            val p = if (openingSlideMs > 0f && elapsed < openingSlideMs) {
                openingStart + (1f - openingStart) * (if (openingAuto) AuthSlideEasing.transform(elapsed / openingSlideMs) else authOutQuart(elapsed / openingSlideMs))
            } else 1f
            val t = (elapsed - openingSlideMs).coerceAtLeast(0f)
            AuthIntroStage(p, t) { reveal ->
                AuthLoginScreen(
                    reveal = reveal, interactive = false, busyAction = "", busy = true,
                    email = loginEmail, onEmail = {}, password = loginPassword, onPassword = {},
                    onBack = {}, onForgot = {}, onRegister = {}, onLogin = {}, onWarn = {}
                )
            }
        } else if (morphMode == AuthMorph.Closing) {
            val u = timeline.value
            val p = 1f - authOutQuart(authPhase(u, .71f, 1f))
            val t = AuthOpenEnd * (1f - authPhase(u, 0f, .75f))
            AuthIntroStage(p, t) { reveal ->
                AuthLoginScreen(
                    reveal = reveal, interactive = false, busyAction = "", busy = true,
                    email = loginEmail, onEmail = {}, password = loginPassword, onPassword = {},
                    onBack = {}, onForgot = {}, onRegister = {}, onLogin = {}, onWarn = {}
                )
            }
        } else if (page == AuthStep.Welcome) {
            AuthWelcome { progress, auto -> openFrom(progress, auto) }
        } else {
            AnimatedContent(
                targetState = page,
                transitionSpec = {
                    val forward = targetState.depth > initialState.depth
                    val entering = slideInHorizontally(
                        animationSpec = tween(340, easing = AuthSlideEasing),
                        initialOffsetX = { if (forward) it / 4 else -it / 4 }
                    ) + fadeIn(tween(240, delayMillis = 50))
                    val leaving = slideOutHorizontally(
                        animationSpec = tween(260, easing = AuthWidenEasing),
                        targetOffsetX = { if (forward) -it / 10 else it / 10 }
                    ) + fadeOut(tween(170))
                    entering togetherWith leaving
                },
                label = "登录页面原生转场"
            ) { current ->
                when (current) {
                AuthStep.Welcome -> Unit
                AuthStep.Login -> AuthLoginScreen(
                    reveal = AuthOpenEnd, interactive = true, busyAction = busyAction, busy = vm.busy,
                    email = loginEmail, onEmail = { loginEmail = it },
                    password = loginPassword, onPassword = { loginPassword = it },
                    onBack = { closeToWelcome() },
                    onForgot = { go(AuthStep.Forgot) },
                    onRegister = { go(AuthStep.Register) },
                    onLogin = {
                        val email = loginEmail.trim()
                        focus.clearFocus()
                        busyAction = "login"
                        vm.login(email, loginPassword, failed = { busyAction = "" })
                    },
                    onWarn = { vm.message(it) }
                )
                AuthStep.Register -> AuthLayout(
                    title = "创建账号",
                    subtitle = "用邮箱注册，开始记录你的观影时光。",
                    onBack = { go(AuthStep.Login) },
                    footer = { AuthFooter("已有账号？", "直接登录") { go(AuthStep.Login) } }
                ) {
                    val fieldsEnabled = busyAction.isEmpty()
                    Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.Top) {
                        Column(Modifier.width(56.dp)) {
                            AuthFieldLabel(if (registerAvatar == "default") "头像" else "更换头像")
                            Spacer(Modifier.height(8.dp))
                            Box(
                                Modifier.size(56.dp).clickable(
                                    enabled = fieldsEnabled
                                ) {
                                    focus.clearFocus()
                                    avatarSheet = true
                                }
                            ) {
                                AuthAvatarImage(registerAvatar, registerAvatarPath, 56.dp, "已选头像")
                                Box(
                                    Modifier.align(Alignment.BottomEnd).size(20.dp).background(AuthPrimary, CircleShape)
                                        .border(2.dp, authSurface, CircleShape),
                                    contentAlignment = Alignment.Center
                                ) {
                                    Icon(UiIcon.Plus, null, Modifier.size(14.dp), AuthWhite)
                                }
                            }
                        }
                        Spacer(Modifier.width(15.dp))
                        AuthField(
                            "昵称", registerName, { registerName = it.take(24) }, "输入你的昵称",
                            modifier = Modifier.weight(1f), enabled = fieldsEnabled
                        )
                    }
                    Spacer(Modifier.height(16.dp))
                    AuthField("邮箱地址", registerEmail, { registerEmail = it.trim() }, "name@example.com", enabled = fieldsEnabled, email = true)
                    Spacer(Modifier.height(16.dp))
                    AuthFieldLabel("邮箱验证码")
                    Spacer(Modifier.height(8.dp))
                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(12.dp), verticalAlignment = Alignment.CenterVertically) {
                        AuthInputBox(
                            value = registerCode,
                            onValueChange = { registerCode = it.filter(Char::isDigit).take(6) },
                            placeholder = "输入 6 位验证码",
                            modifier = Modifier.weight(1f),
                            enabled = fieldsEnabled,
                            numeric = true
                        )
                        AuthCodeButton(
                            cooldown = registerCooldown,
                            sending = busyAction == "send-register",
                            enabled = !vm.busy && busyAction.isEmpty()
                        ) { sendRegisterCode() }
                    }
                    Spacer(Modifier.height(8.dp))
                    AuthHelper("验证码将发送到上述邮箱。")
                    Spacer(Modifier.height(16.dp))
                    AuthField(
                        "密码", registerPassword, { registerPassword = it }, "设置密码",
                        enabled = fieldsEnabled, secret = true, imeAction = ImeAction.Done
                    )
                    Spacer(Modifier.height(24.dp))
                    AuthPrimaryButton("注册", loading = busyAction == "register", enabled = !vm.busy && busyAction.isEmpty()) {
                        submitRegister()
                    }
                }
                AuthStep.Forgot -> AuthLayout(
                    title = "忘记密码",
                    subtitle = "输入注册邮箱，验证后即可设置新密码。",
                    onBack = { go(AuthStep.Login) }
                ) {
                    val fieldsEnabled = busyAction.isEmpty()
                    AuthField("注册邮箱", resetEmail, { resetEmail = it.trim() }, "name@example.com", enabled = fieldsEnabled, email = true)
                    Spacer(Modifier.height(20.dp))
                    AuthFieldLabel("邮箱验证码")
                    Spacer(Modifier.height(8.dp))
                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(12.dp), verticalAlignment = Alignment.CenterVertically) {
                        AuthInputBox(
                            value = resetCode,
                            onValueChange = { resetCode = it.filter(Char::isDigit).take(6) },
                            placeholder = "输入 6 位验证码",
                            modifier = Modifier.weight(1f),
                            enabled = fieldsEnabled,
                            numeric = true
                        )
                        AuthCodeButton(
                            cooldown = resetCooldown,
                            sending = busyAction == "send-reset",
                            enabled = !vm.busy && busyAction.isEmpty()
                        ) { sendResetCode() }
                    }
                    Spacer(Modifier.height(8.dp))
                    AuthHelper("验证码将发送到上述邮箱。")
                    Spacer(Modifier.height(24.dp))
                    AuthPrimaryButton("验证并继续", enabled = !vm.busy && busyAction.isEmpty()) {
                        when {
                            !validEmail(resetEmail) -> vm.message("请输入有效的邮箱地址")
                            resetCode.length != 6 -> vm.message("请输入 6 位邮箱验证码")
                            else -> {
                                resetPassword = ""
                                resetConfirm = ""
                                go(AuthStep.Reset)
                            }
                        }
                    }
                    Spacer(Modifier.height(16.dp))
                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.Center) {
                        AuthLink("返回登录", AuthAccent) { go(AuthStep.Login) }
                    }
                }
                AuthStep.Reset -> AuthLayout(
                    title = "设置新密码",
                    subtitle = "设置新密码后，即可用它重新登录片刻。",
                    onBack = { go(AuthStep.Forgot) }
                ) {
                    val fieldsEnabled = busyAction.isEmpty()
                    AuthField("新密码", resetPassword, { resetPassword = it }, "输入新密码", enabled = fieldsEnabled, secret = true)
                    Spacer(Modifier.height(20.dp))
                    AuthField("确认新密码", resetConfirm, { resetConfirm = it }, "再输入一次新密码", enabled = fieldsEnabled, secret = true, imeAction = ImeAction.Done)
                    Spacer(Modifier.height(24.dp))
                    AuthPrimaryButton("保存新密码", loading = busyAction == "reset", enabled = !vm.busy && busyAction.isEmpty()) {
                        submitReset()
                    }
                }
                AuthStep.RegisterDone -> AuthLayout(
                    title = "注册成功",
                    subtitle = "账号已创建，现在可以使用邮箱和密码登录。",
                    onBack = { go(AuthStep.Login) }
                ) {
                    AuthPrimaryButton("前往登录") {
                        loginPassword = ""
                        go(AuthStep.Login)
                    }
                }
                AuthStep.PasswordDone -> AuthLayout(
                    title = "密码已更新",
                    subtitle = "请使用你的新密码重新登录。",
                    onBack = { go(AuthStep.Login) }
                ) {
                    AuthPrimaryButton("返回登录") {
                        resetEmail = ""
                        resetCode = ""
                        loginPassword = ""
                        go(AuthStep.Login)
                    }
                }
            }
        }
        }
        if (page == AuthStep.Register && avatarSheet) {
            AuthAvatarSheet(
                selected = registerAvatar,
                onDismiss = { avatarSheet = false },
                onSelect = { key ->
                    registerAvatar = key
                    registerAvatarPath = ""
                    avatarSheet = false
                },
                onUpload = {
                    avatarSheet = false
                    pickCustomAvatar()
                }
            )
        }
    }
}

@Composable
private fun AuthLoginScreen(
    reveal: Float,
    interactive: Boolean,
    busyAction: String,
    busy: Boolean,
    email: String,
    onEmail: (String) -> Unit,
    password: String,
    onPassword: (String) -> Unit,
    onBack: () -> Unit,
    onForgot: () -> Unit,
    onRegister: () -> Unit,
    onLogin: () -> Unit,
    onWarn: (String) -> Unit
) {
    AuthLayout(
        title = "登录片刻",
        subtitle = "记录每一刻的观影时光",
        reveal = reveal,
        onBack = { if (interactive) onBack() },
        footer = { AuthFooter("还没有账号？", "立即注册") { if (interactive) onRegister() } }
    ) { time ->
        val fieldsEnabled = interactive && busyAction.isEmpty()
        AuthField(
            "邮箱地址", email, { if (interactive) onEmail(it) }, "name@example.com",
            modifier = Modifier.authEntry(time, 765f), enabled = fieldsEnabled, email = true
        )
        Spacer(Modifier.height(20.dp))
        AuthField(
            "密码", password, { if (interactive) onPassword(it) }, "输入密码",
            modifier = Modifier.authEntry(time, 855f), enabled = fieldsEnabled,
            secret = true, imeAction = ImeAction.Done
        )
        Spacer(Modifier.height(20.dp))
        Row(Modifier.fillMaxWidth().authEntry(time, 945f, 10f), horizontalArrangement = Arrangement.End) {
            AuthLink("忘记密码？", AuthAccent) { if (interactive) onForgot() }
        }
        Spacer(Modifier.height(24.dp))
        Box(Modifier.fillMaxWidth().authEntry(time, 1035f, 20f, scales = true)) {
            AuthPrimaryButton(
                "登录", loading = interactive && busyAction == "login",
                enabled = interactive && !busy && busyAction.isEmpty()
            ) {
                if (interactive) {
                    val address = email.trim()
                    val accountProblem = when {
                        Edition.mockAuth && address.isEmpty() -> "请输入账号"
                        !Edition.mockAuth && !validEmail(address) -> "请输入有效的邮箱地址"
                        else -> null
                    }
                    when {
                        accountProblem != null -> onWarn(accountProblem)
                        password.isBlank() -> onWarn("请输入密码")
                        else -> onLogin()
                    }
                }
            }
        }
    }
}

@Composable
private fun AuthLayout(
    title: String,
    subtitle: String,
    onBack: () -> Unit,
    footer: (@Composable () -> Unit)? = null,
    reveal: Float = AuthOpenEnd,
    content: @Composable ColumnScope.(Float) -> Unit
) {
    val density = LocalDensity.current
    val bottomInset = with(density) { WindowInsets.navigationBars.getBottom(this).toDp() }
    val footerGap = maxOf(0.dp, 45.dp - bottomInset)
    val imeVisible = WindowInsets.ime.getBottom(density) > 0
    val headerReveal = authSmooth(authPhase(reveal, 250f, 585f))
    val tone = authSmooth(authPhase(reveal, 135f, 570f))
    val surface = authSurface
    val paperTone = lerp(Color.White, surface, tone)
    val fieldBrush = remember(surface) {
        Brush.verticalGradient(0f to surface, .75f to surface, 1f to AuthWarm)
    }
    Box(Modifier.fillMaxSize().background(paperTone)) {
        if (headerReveal > 0f) {
            Box(Modifier.fillMaxSize().graphicsLayer { alpha = headerReveal }.background(fieldBrush)) {
                AsyncImage(
                    R.drawable.auth_backdrop, null,
                    Modifier.fillMaxWidth().aspectRatio(402f / 284f).align(Alignment.TopCenter),
                    colorFilter = if (cinemaDark) null else AuthBackdropFilter,
                    contentScale = ContentScale.FillWidth
                )
            }
        }
        Box(Modifier.fillMaxSize().statusBarsPadding()) {
            Column(
                Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(bottom = 108.dp)
            ) {
                Box(Modifier.fillMaxWidth().height(44.dp)) {
                    Box(
                        Modifier.authEntry(reveal, 550f, 6f)
                            .align(Alignment.CenterStart).offset(x = 16.dp).size(44.dp)
                            .clip(CircleShape).clickable(
                                role = Role.Button,
                                onClick = onBack
                            ),
                        contentAlignment = Alignment.Center
                    ) {
                        Icon(UiIcon.ChevronLeft, "返回", Modifier.size(24.dp), AuthInk)
                    }
                }
                Spacer(Modifier.height(8.dp))
                Column(Modifier.fillMaxWidth().padding(horizontal = 24.dp)) {
                    Text(
                        title, color = AuthInk, fontSize = 32.sp, lineHeight = 42.sp,
                        fontWeight = FontWeight.Bold, fontFamily = FontFamily.SansSerif, maxLines = 1,
                        modifier = Modifier.authEntry(reveal, 585f, 18f)
                    )
                    Spacer(Modifier.height(8.dp))
                    Text(
                        subtitle, color = AuthBody, fontSize = 14.sp, lineHeight = 22.sp,
                        fontWeight = FontWeight.Normal, fontFamily = FontFamily.SansSerif,
                        modifier = Modifier.authEntry(reveal, 670f, 14f)
                    )
                    Spacer(Modifier.height(32.dp))
                    content(reveal)
                }
            }
            if (footer != null && !imeVisible) {
                Box(
                    Modifier.authEntry(reveal, 1160f, 12f)
                        .align(Alignment.BottomCenter).navigationBarsPadding().padding(bottom = footerGap)
                ) { footer() }
            }
        }
    }
}

@Composable
private fun AuthFooter(prefix: String?, action: String, onClick: () -> Unit) {
    Row(verticalAlignment = Alignment.CenterVertically) {
        if (prefix != null) {
            Text(prefix, color = AuthPlaceholder, fontSize = 14.sp, lineHeight = 22.sp, fontFamily = FontFamily.SansSerif)
            Spacer(Modifier.width(4.dp))
        }
        AuthLink(action, AuthAccent, onClick)
    }
}

@Composable
private fun AuthLink(text: String, color: Color, onClick: () -> Unit) {
    Text(
        text, color = color, fontSize = 14.sp, lineHeight = 22.sp,
        fontFamily = FontFamily.SansSerif, maxLines = 1,
        modifier = Modifier.clip(RoundedCornerShape(4.dp)).clickable(
            role = Role.Button,
            onClick = onClick
        )
    )
}

@Composable
private fun AuthFieldLabel(text: String) {
    Text(
        text, color = AuthBody, fontSize = 13.sp, lineHeight = 20.sp,
        fontWeight = FontWeight.Medium, fontFamily = FontFamily.SansSerif, maxLines = 1
    )
}

@Composable
private fun AuthHelper(text: String) {
    Text(text, color = AuthPlaceholder, fontSize = 12.sp, lineHeight = 18.sp, fontFamily = FontFamily.SansSerif)
}

@Composable
private fun AuthField(
    label: String,
    value: String,
    update: (String) -> Unit,
    placeholder: String,
    modifier: Modifier = Modifier,
    enabled: Boolean = true,
    secret: Boolean = false,
    email: Boolean = false,
    numeric: Boolean = false,
    imeAction: ImeAction = ImeAction.Next
) {
    Column(modifier) {
        AuthFieldLabel(label)
        Spacer(Modifier.height(8.dp))
        AuthInputBox(value, update, placeholder, Modifier.fillMaxWidth(), enabled, secret, email, numeric, imeAction)
    }
}

@Composable
private fun AuthInputBox(
    value: String,
    onValueChange: (String) -> Unit,
    placeholder: String,
    modifier: Modifier,
    enabled: Boolean,
    secret: Boolean = false,
    email: Boolean = false,
    numeric: Boolean = false,
    imeAction: ImeAction = ImeAction.Next
) {
    var reveal by remember { mutableStateOf(false) }
    val focus = LocalFocusManager.current
    Row(
        modifier.height(56.dp)
            .shadow(InputShadowElevation, AuthShape, clip = false, ambientColor = InputShadowColor, spotColor = InputShadowColor)
            .clip(AuthShape).background(Color.White)
            .padding(start = 16.dp, end = if (secret) 0.dp else 16.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Box(Modifier.weight(1f), contentAlignment = Alignment.CenterStart) {
            if (value.isEmpty()) {
                Text(placeholder, color = AuthPlaceholder, fontSize = 14.sp, lineHeight = 22.sp, fontFamily = FontFamily.SansSerif, maxLines = 1)
            }
            BasicTextField(
                value = value, onValueChange = onValueChange, modifier = Modifier.fillMaxWidth(), enabled = enabled,
                singleLine = true,
                textStyle = TextStyle(color = AuthInk, fontSize = 14.sp, lineHeight = 22.sp, fontFamily = FontFamily.SansSerif),
                cursorBrush = SolidColor(AuthPrimary),
                visualTransformation = if (secret && !reveal) PasswordVisualTransformation() else VisualTransformation.None,
                keyboardOptions = KeyboardOptions(
                    keyboardType = when {
                        secret -> KeyboardType.Password
                        email -> KeyboardType.Email
                        numeric -> KeyboardType.Number
                        else -> KeyboardType.Text
                    },
                    imeAction = imeAction
                ),
                keyboardActions = KeyboardActions(onDone = { focus.clearFocus() })
            )
        }
        if (secret) {
            Box(
                Modifier.size(44.dp).clip(CircleShape).clickable(
                    role = Role.Button
                ) { reveal = !reveal },
                contentAlignment = Alignment.Center
            ) {
                Icon(
                    if (reveal) UiIcon.EyeOff else UiIcon.Eye,
                    if (reveal) "隐藏密码" else "显示密码", Modifier.size(20.dp), AuthPlaceholder
                )
            }
        }
    }
}

@Composable
private fun AuthCodeButton(cooldown: Int, sending: Boolean, enabled: Boolean, onClick: () -> Unit) {
    val counting = cooldown > 0
    val source = rememberPressSource()
    val ready = !counting && !sending
    Box(
        Modifier.width(116.dp).height(56.dp).pressScale(source)
            .clip(AuthShape).background(if (ready) AuthTint else Color.White)
            .clickable(
                interactionSource = source, indication = null,
                enabled = enabled && ready, role = Role.Button, onClick = onClick
            ),
        contentAlignment = Alignment.Center
    ) {
        Text(
            when {
                counting -> "$cooldown 秒后重发"
                sending -> "发送中…"
                else -> "发送验证码"
            },
            color = if (ready) AuthAccent else AuthPlaceholder,
            fontSize = 13.sp, lineHeight = 20.sp, fontWeight = FontWeight.Medium, fontFamily = FontFamily.SansSerif, maxLines = 1
        )
    }
}

@Composable
private fun AuthPrimaryButton(
    text: String,
    loading: Boolean = false,
    enabled: Boolean = true,
    onClick: () -> Unit
) {
    val source = rememberPressSource()
    Box(
        Modifier.fillMaxWidth().height(56.dp).pressScale(source)
            .clip(AuthShape).background(if (enabled || loading) AuthPrimary else AuthPrimary.copy(alpha = .88f))
            .clickable(
                interactionSource = source, indication = null,
                enabled = enabled && !loading, role = Role.Button, onClick = onClick
            ),
        contentAlignment = Alignment.Center
    ) {
        if (loading) {
            CircularProgressIndicator(Modifier.size(20.dp), color = Color.White, strokeWidth = 2.dp)
        } else {
            Text(text, color = Color.White, fontSize = 16.sp, lineHeight = 24.sp, fontWeight = FontWeight.Medium, fontFamily = FontFamily.SansSerif, maxLines = 1)
        }
    }
}

@Composable
private fun AuthWelcome(onOpen: (progress: Float, auto: Boolean) -> Unit) {
    BoxWithConstraints(Modifier.fillMaxSize()) {
        val k = maxWidth.value / 402f
        val trackWidth = (310f * k).dp
        val thumbWidth = (52.4f * k).dp
        val startX = (7.09f * k).dp
        val maxTravel = with(LocalDensity.current) { (trackWidth - thumbWidth - startX * 2f).toPx() }
        var progress by remember { mutableFloatStateOf(0f) }
        val scope = rememberCoroutineScope()
        fun retreat() {
            scope.launch {
                animate(progress, 0f, animationSpec = tween(320, easing = AuthRetreatEasing)) { value, _ -> progress = value }
            }
        }
        val gesture = Modifier.clickable(
            role = Role.Button
        ) {
            if (progress < .84f) onOpen(progress, true)
        }.pointerInput(maxTravel) {
            detectHorizontalDragGestures(
                onDragStart = { },
                onHorizontalDrag = { change, dragAmount ->
                    change.consume()
                    progress = (progress + dragAmount / maxTravel).coerceIn(0f, 1f)
                    if (progress >= .999f) onOpen(1f, false)
                },
                onDragEnd = {
                    if (progress >= .84f) onOpen(progress, false) else retreat()
                },
                onDragCancel = { retreat() }
            )
        }.semantics { contentDescription = "向右滑动滑块开始" }
        AuthIntroStage(progress, 0f, gesture)
    }
}

/**
 * Keeps the intro and login in one visual stage while the white slider morphs into
 * the login paper, reproducing the prototype's clip, easing and staggered entries.
 */
@Composable
private fun AuthIntroStage(
    p: Float,
    t: Float,
    modifier: Modifier = Modifier,
    login: @Composable (reveal: Float) -> Unit = {}
) {
    BoxWithConstraints(Modifier.fillMaxSize().background(AuthStartBackground)) {
        val k = maxWidth.value / 402f
        val maxW = maxWidth.value
        val maxH = maxHeight.value
        val density = LocalDensity.current.density
        val brandTop = maxH * 512f / 874f
        val trackWidth = 310f * k
        val trackHeight = 60f * k
        val trackLeft = (maxW - trackWidth) / 2f
        val trackTop = brandTop + 222f * k
        val thumbWidth = 52.4f * k
        val thumbHeight = 44f * k
        val thumbStart = 7.09f * k
        val travel = trackWidth - thumbWidth - 2f * thumbStart
        val lift = AuthRiseEasing.transform(authPhase(t, 50f, 595f))
        val spread = AuthWidenEasing.transform(authPhase(t, 25f, 425f))
        val bottom = AuthWidenEasing.transform(authPhase(t, 35f, 410f))
        val disappear = authSmooth(authPhase(t, 0f, 155f))
        val hintHide = authSmooth(authPhase(p, .04f, .33f))
        val shadowAlpha = 1f - authSmooth(authPhase(t, 15f, 175f))
        val leaving = authSmooth(authPhase(t, 10f, 245f))
        val radius = 30f * k + 20f * k * sin(PI * lift).toFloat() - 30f * k * authSmooth(authPhase(t, 305f, 595f))
        val insetLeft = trackLeft * (1f - spread)
        val insetRight = (maxW - trackLeft - trackWidth) * (1f - spread)
        val insetTop = trackTop * (1f - lift)
        val insetBottom = (maxH - trackTop - trackHeight) * (1f - bottom)
        val paperShape = AuthMorphShape(
            insetLeft * density, insetTop * density,
            (maxW - insetRight) * density, (maxH - insetBottom) * density,
            radius.coerceAtLeast(0f) * density
        )
        val pillShape = RoundedCornerShape((30f * k).dp)
        AsyncImage(
            R.drawable.auth_start_posters, null, Modifier.fillMaxSize(),
            contentScale = ContentScale.Crop
        )
        Box(
            Modifier.fillMaxSize().background(
                Brush.verticalGradient(
                    0f to Color(1f, .31f, 0f, .30f),
                    .30f to Color(.024f, .024f, .043f, .14f),
                    .54f to Color(.025f, .025f, .045f, .54f),
                    .71f to Color(.025f, .025f, .045f, .77f),
                    1f to Color(.025f, .025f, .045f, .90f)
                )
            )
        )
        Column(
            Modifier.align(Alignment.TopCenter).fillMaxWidth().offset(y = brandTop.dp)
                .graphicsLayer {
                    alpha = 1f - leaving
                    translationY = (-14f * k * leaving).dp.toPx()
                },
            horizontalAlignment = Alignment.CenterHorizontally
        ) {
            Image(painterResource(R.drawable.auth_logo), null, Modifier.size((75f * k).dp))
            Spacer(Modifier.height((15f * k).dp))
            Text(
                "片刻", color = Color.White, fontSize = (32f * k).sp, lineHeight = (50f * k).sp,
                fontWeight = FontWeight.SemiBold, letterSpacing = (.96f * k).sp, fontFamily = FontFamily.SansSerif
            )
            Spacer(Modifier.height((30f * k).dp))
            Text(
                "记录每一刻的观影时光", color = Color.White, fontSize = (20f * k).sp, lineHeight = (22f * k).sp,
                fontWeight = FontWeight.Medium, fontFamily = FontFamily.SansSerif, textAlign = TextAlign.Center
            )
        }
        if (shadowAlpha > 0f) {
            Box(
                Modifier.offset(x = trackLeft.dp, y = trackTop.dp).width(trackWidth.dp).height(trackHeight.dp)
                    .graphicsLayer { alpha = shadowAlpha }
                    .shadow((16f * k).dp, pillShape, clip = false, ambientColor = AuthPrimary, spotColor = AuthPrimary)
                    .background(Color.White, pillShape)
            )
        }
        Box(Modifier.fillMaxSize().clip(paperShape)) { login(t) }
        Box(
            Modifier.offset(x = trackLeft.dp, y = trackTop.dp).width(trackWidth.dp).height(trackHeight.dp),
            contentAlignment = Alignment.Center
        ) {
            Text(
                "滑动开始", color = AuthInk, fontSize = (17f * k).sp, lineHeight = (24f * k).sp,
                fontWeight = FontWeight.SemiBold, letterSpacing = (.85f * k).sp, fontFamily = FontFamily.SansSerif,
                modifier = Modifier.graphicsLayer {
                    alpha = 1f - hintHide
                    translationX = (-10f * k * hintHide).dp.toPx()
                }
            )
        }
        Box(
            Modifier.offset(x = (trackLeft + thumbStart + travel * p.coerceIn(0f, 1f)).dp, y = (trackTop + 8f * k).dp)
                .width(thumbWidth.dp).height(thumbHeight.dp)
                .graphicsLayer {
                    alpha = 1f - disappear
                    val s = 1f - .55f * disappear
                    scaleX = s
                    scaleY = s
                    transformOrigin = TransformOrigin.Center
                }
                .clip(RoundedCornerShape(50)).background(AuthPrimary)
                .then(modifier),
            contentAlignment = Alignment.Center
        ) {
            Icon(UiIcon.ChevronsRight, null, Modifier.size((20f * k).dp), Color.White)
        }
    }
}

@Composable
private fun AuthAvatarImage(source: String, customPath: String, size: Dp, description: String) {
    val shape = CircleShape
    if (source == "custom" && customPath.isNotBlank()) {
        AsyncImage(
            model = File(customPath), contentDescription = description,
            modifier = Modifier.size(size).clip(shape), contentScale = ContentScale.Crop
        )
    } else {
        Image(
            painterResource(authAvatarResource(source) ?: R.drawable.auth_avatar_default), description,
            Modifier.size(size).clip(shape), contentScale = ContentScale.Crop
        )
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
internal fun AuthAvatarSheet(
    selected: String,
    onDismiss: () -> Unit,
    onSelect: (String) -> Unit,
    onUpload: () -> Unit
) {
    val state = rememberModalBottomSheetState(skipPartiallyExpanded = true)
    val scope = rememberCoroutineScope()
    fun settleThen(action: () -> Unit) {
        scope.launch {
            state.hide()
            action()
        }
    }
    PianKeSheet(onDismissRequest = onDismiss, sheetState = state,
        handleWidth = 36.dp, handleTop = 12.dp, handleBottom = 0.dp, backgroundColor = AuthSheetSurface,
        blurWindow = false) {
        Box(Modifier.fillMaxWidth().height(418.dp)) {
            Row(
                Modifier.fillMaxWidth().padding(start = 24.dp, end = 24.dp).height(68.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                Text(
                    "选择头像", color = AuthInk, fontSize = 20.sp, lineHeight = 28.sp,
                    fontWeight = FontWeight.Bold, fontFamily = FontFamily.SansSerif,
                    modifier = Modifier.weight(1f)
                )
                Box(
                    Modifier.size(44.dp).clip(CircleShape).clickable(
                        role = Role.Button
                    ) { settleThen(onDismiss) },
                    contentAlignment = Alignment.Center
                ) {
                    Icon(UiIcon.X, "关闭", Modifier.size(24.dp), AuthBody)
                }
            }
            BoxWithConstraints(
                Modifier.align(Alignment.TopCenter).padding(top = 68.dp).fillMaxWidth().padding(horizontal = 24.dp)
            ) {
                val cell = if (maxWidth >= 312.dp) 78.dp else (maxWidth - 24.dp) / 4
                Column(Modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(16.dp)) {
                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                        authAvatars.take(4).forEach { avatar ->
                            AuthAvatarChoice(avatar, selected == avatar.key, cell) {
                                settleThen { onSelect(avatar.key) }
                            }
                        }
                    }
                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                        authAvatars.drop(4).forEach { avatar ->
                            AuthAvatarChoice(avatar, selected == avatar.key, cell) {
                                settleThen { onSelect(avatar.key) }
                            }
                        }
                    }
                }
            }
            Column(
                Modifier.align(Alignment.TopCenter).padding(top = 258.dp).fillMaxWidth().padding(horizontal = 24.dp),
                verticalArrangement = Arrangement.spacedBy(12.dp)
            ) {
                AuthSheetButton("上传自定义头像", AuthPrimary, Color.White) { settleThen(onUpload) }
                AuthSheetButton("恢复默认头像", Color.White, AuthBody) { settleThen { onSelect("default") } }
            }
        }
    }
}

@Composable
private fun AuthAvatarChoice(avatar: AuthAvatar, selected: Boolean, size: Dp = 78.dp, onClick: () -> Unit) {
    Box(
        Modifier.size(size).clip(CircleShape)
            .then(if (selected) Modifier.border(2.5.dp, AuthPrimary, CircleShape) else Modifier)
            .clickable(
                role = Role.Button, onClick = onClick
            ),
        contentAlignment = Alignment.Center
    ) {
        Image(
            painterResource(avatar.art), avatar.name, Modifier.size(size - 10.dp).clip(CircleShape),
            contentScale = ContentScale.Crop
        )
    }
}

@Composable
private fun AuthSheetButton(text: String, background: Color, foreground: Color, onClick: () -> Unit) {
    val source = rememberPressSource()
    Box(
        Modifier.fillMaxWidth().height(48.dp).pressScale(source).clip(AuthShape).background(background)
            .clickable(
                interactionSource = source, indication = null, role = Role.Button, onClick = onClick
            ),
        contentAlignment = Alignment.Center
    ) {
        Text(text, color = foreground, fontSize = 14.sp, lineHeight = 22.sp, fontFamily = FontFamily.SansSerif)
    }
}
