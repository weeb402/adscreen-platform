package com.adscreen.player.ui.pairing

import androidx.compose.foundation.background
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.adscreen.player.BuildConfig

@Composable
fun PairingScreen(
    initialServerUrl: String,
    isLoading: Boolean,
    errorMessage: String?,
    onPair: (serverUrl: String, pairingCode: String) -> Unit
) {
    var pairingCode by remember { mutableStateOf("") }
    var serverUrl by remember { mutableStateOf(initialServerUrl) }
    var showAdvanced by remember { mutableStateOf(false) }
    var showOverridePin by remember { mutableStateOf(false) }
    var overridePin by remember { mutableStateOf("") }
    var overridePinError by remember { mutableStateOf<String?>(null) }

    Surface(
        modifier = Modifier.fillMaxSize(),
        color = Color(0xFF0F172A) // Slate-900
    ) {
        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(32.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.Center
        ) {
            // App Working Title. Long-press still opens the technician PIN
            // dialog for locked-down deployments.
            Column(
                horizontalAlignment = Alignment.CenterHorizontally,
                modifier = Modifier.pointerInput(Unit) {
                    detectTapGestures(
                        onLongPress = {
                            if (BuildConfig.SERVER_OVERRIDE_PIN.isNotBlank()) {
                                overridePin = ""
                                overridePinError = null
                                showOverridePin = true
                            }
                        }
                    )
                }
            ) {
                Text(
                    text = BuildConfig.APP_NAME,
                    fontSize = 32.sp,
                    fontWeight = FontWeight.Black,
                    color = Color.White,
                    letterSpacing = 1.sp
                )
                Text(
                    text = "Android Advertising & Kiosk Player",
                    fontSize = 14.sp,
                    color = Color(0xFF94A3B8),
                    modifier = Modifier.padding(top = 4.dp, bottom = 32.dp)
                )
            }

            // Pairing Card
            Card(
                shape = RoundedCornerShape(24.dp),
                colors = CardDefaults.cardColors(containerColor = Color(0xFF1E293B)),
                modifier = Modifier
                    .widthIn(max = 480.dp)
                    .fillMaxWidth()
            ) {
                Column(
                    modifier = Modifier.padding(28.dp),
                    horizontalAlignment = Alignment.CenterHorizontally
                ) {
                    Text(
                        text = "Enter 6-Character Pairing Code",
                        fontSize = 18.sp,
                        fontWeight = FontWeight.Bold,
                        color = Color.White
                    )
                    Text(
                        text = "Enter the 6-character code generated from your web management dashboard.",
                        fontSize = 12.sp,
                        color = Color(0xFF94A3B8),
                        textAlign = TextAlign.Center,
                        modifier = Modifier.padding(top = 6.dp, bottom = 20.dp)
                    )

                    OutlinedTextField(
                        value = pairingCode,
                        onValueChange = {
                            pairingCode = formatPairingCodeInput(it)
                        },
                        singleLine = true,
                        textStyle = LocalTextStyle.current.copy(
                            fontSize = 32.sp,
                            fontWeight = FontWeight.Bold,
                            fontFamily = FontFamily.Monospace,
                            textAlign = TextAlign.Center,
                            color = Color(0xFF818CF8) // Indigo-400
                        ),
                        placeholder = {
                            Text(
                                "A1B2C3",
                                fontSize = 32.sp,
                                fontWeight = FontWeight.Bold,
                                fontFamily = FontFamily.Monospace,
                                textAlign = TextAlign.Center,
                                color = Color(0xFF475569)
                            )
                        },
                        keyboardOptions = KeyboardOptions(
                            capitalization = KeyboardCapitalization.Characters,
                            keyboardType = KeyboardType.Ascii,
                            imeAction = ImeAction.Done
                        ),
                        keyboardActions = KeyboardActions(
                            onDone = {
                                if (isPairingCodeComplete(pairingCode) && !isLoading) {
                                    onPair(serverUrl, pairingCode)
                                }
                            }
                        ),
                        colors = OutlinedTextFieldDefaults.colors(
                            focusedBorderColor = Color(0xFF6366F1),
                            unfocusedBorderColor = Color(0xFF334155),
                            focusedContainerColor = Color(0xFF0F172A),
                            unfocusedContainerColor = Color(0xFF0F172A)
                        ),
                        shape = RoundedCornerShape(16.dp),
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(bottom = 16.dp)
                    )

                    if (!errorMessage.isNullOrBlank()) {
                        Text(
                            text = errorMessage,
                            color = Color(0xFFF87171),
                            fontSize = 12.sp,
                            textAlign = TextAlign.Center,
                            modifier = Modifier.padding(bottom = 16.dp)
                        )
                    }

                    Button(
                        onClick = { onPair(serverUrl, pairingCode) },
                        enabled = isPairingCodeComplete(pairingCode) && !isLoading,
                        shape = RoundedCornerShape(12.dp),
                        colors = ButtonDefaults.buttonColors(
                            containerColor = Color(0xFF6366F1),
                            disabledContainerColor = Color(0xFF334155)
                        ),
                        modifier = Modifier
                            .fillMaxWidth()
                            .height(52.dp)
                    ) {
                        if (isLoading) {
                            CircularProgressIndicator(
                                color = Color.White,
                                modifier = Modifier.size(24.dp)
                            )
                        } else {
                            Text(
                                "Pair & Activate Player",
                                fontSize = 15.sp,
                                fontWeight = FontWeight.SemiBold
                            )
                        }
                    }

                    // Public download builds need a discoverable way to point
                    // the player at a custom deployment domain. The server URL
                    // is not a secret, so the control is visible; the long-press
                    // PIN flow above remains available for locked-down devices.
                    TextButton(
                        onClick = { showAdvanced = !showAdvanced },
                        modifier = Modifier.padding(top = 4.dp)
                    ) {
                        Text(
                            text = if (showAdvanced) "Hide Server Settings" else "Custom Server Settings",
                            fontSize = 12.sp,
                            color = Color(0xFF818CF8)
                        )
                    }

                    if (showAdvanced) {
                        Text(
                            text = "Server Base URL (for example https://adscreen-web.vercel.app)",
                            fontSize = 11.sp,
                            color = Color(0xFFF59E0B),
                            modifier = Modifier.padding(top = 4.dp, bottom = 4.dp)
                        )
                        OutlinedTextField(
                            value = serverUrl,
                            onValueChange = { serverUrl = it },
                            label = { Text("Server Base URL", color = Color(0xFF94A3B8)) },
                            singleLine = true,
                            textStyle = LocalTextStyle.current.copy(
                                fontSize = 13.sp,
                                color = Color.White
                            ),
                            colors = OutlinedTextFieldDefaults.colors(
                                focusedBorderColor = Color(0xFF6366F1),
                                unfocusedBorderColor = Color(0xFF334155)
                            ),
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(top = 8.dp)
                        )
                    }
                }
            }
        }
    }

    if (showOverridePin) {
        AlertDialog(
            onDismissRequest = {
                showOverridePin = false
                overridePin = ""
                overridePinError = null
            },
            title = { Text("Technician PIN") },
            text = {
                Column {
                    Text(
                        "Enter the technician PIN to change the server URL.",
                        fontSize = 12.sp,
                        color = Color(0xFF94A3B8),
                        modifier = Modifier.padding(bottom = 12.dp)
                    )
                    OutlinedTextField(
                        value = overridePin,
                        onValueChange = {
                            overridePin = it.filter(Char::isDigit).take(12)
                            overridePinError = null
                        },
                        singleLine = true,
                        label = { Text("PIN") },
                        visualTransformation = PasswordVisualTransformation(),
                        keyboardOptions = KeyboardOptions(
                            keyboardType = KeyboardType.NumberPassword,
                            imeAction = ImeAction.Done
                        ),
                        colors = OutlinedTextFieldDefaults.colors(
                            focusedBorderColor = Color(0xFF6366F1),
                            unfocusedBorderColor = Color(0xFF334155)
                        ),
                        modifier = Modifier.fillMaxWidth()
                    )
                    if (overridePinError != null) {
                        Text(
                            text = overridePinError!!,
                            color = Color(0xFFF87171),
                            fontSize = 12.sp,
                            modifier = Modifier.padding(top = 8.dp)
                        )
                    }
                }
            },
            confirmButton = {
                TextButton(
                    onClick = {
                        if (overridePin == BuildConfig.SERVER_OVERRIDE_PIN) {
                            showAdvanced = true
                            showOverridePin = false
                            overridePin = ""
                            overridePinError = null
                        } else {
                            overridePinError = "Incorrect PIN"
                        }
                    }
                ) {
                    Text("Unlock")
                }
            },
            dismissButton = {
                TextButton(
                    onClick = {
                        showOverridePin = false
                        overridePin = ""
                        overridePinError = null
                    }
                ) {
                    Text("Cancel")
                }
            }
        )
    }
}
