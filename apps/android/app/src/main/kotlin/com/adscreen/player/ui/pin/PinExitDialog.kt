package com.adscreen.player.ui.pin

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.window.Dialog

@Composable
fun PinExitDialog(
    isLockedOut: Boolean,
    remainingLockoutSeconds: Int,
    errorMessage: String?,
    onVerifyPin: (pin: String) -> Unit,
    onVerifyRecoveryCode: (code: String) -> Unit,
    onDismiss: () -> Unit
) {
    var pinText by remember { mutableStateOf("") }
    var isEmergencyMode by remember { mutableStateOf(false) }

    Dialog(onDismissRequest = onDismiss) {
        Surface(
            shape = RoundedCornerShape(20.dp),
            color = Color(0xFF1E293B), // Slate-800
            modifier = Modifier
                .widthIn(max = 380.dp)
                .fillMaxWidth()
        ) {
            Column(
                modifier = Modifier.padding(24.dp),
                horizontalAlignment = Alignment.CenterHorizontally
            ) {
                Text(
                    text = if (isEmergencyMode) "Emergency Recovery" else "Technician PIN Exit",
                    fontSize = 18.sp,
                    fontWeight = FontWeight.Bold,
                    color = Color.White
                )

                Text(
                    text = if (isEmergencyMode)
                        "Enter the 8-digit emergency recovery code provided by your administrator."
                    else
                        "Enter the exit PIN to unlock full Android system controls.",
                    fontSize = 12.sp,
                    color = Color(0xFF94A3B8),
                    textAlign = TextAlign.Center,
                    modifier = Modifier.padding(top = 6.dp, bottom = 18.dp)
                )

                if (isLockedOut) {
                    Box(
                        modifier = Modifier
                            .fillMaxWidth()
                            .background(Color(0xFF451A1A), RoundedCornerShape(10.dp))
                            .padding(12.dp)
                    ) {
                        Text(
                            text = "Too many failed attempts. Locked out for ${remainingLockoutSeconds}s.",
                            color = Color(0xFFFCA5A5),
                            fontSize = 12.sp,
                            textAlign = TextAlign.Center,
                            modifier = Modifier.fillMaxWidth()
                        )
                    }
                    Spacer(modifier = Modifier.height(16.dp))
                } else {
                    OutlinedTextField(
                        value = pinText,
                        onValueChange = {
                            val maxLen = if (isEmergencyMode) 8 else 8
                            if (it.length <= maxLen && it.all { char -> char.isDigit() }) {
                                pinText = it
                            }
                        },
                        singleLine = true,
                        visualTransformation = if (isEmergencyMode) androidx.compose.ui.text.input.VisualTransformation.None else PasswordVisualTransformation(),
                        textStyle = LocalTextStyle.current.copy(
                            fontSize = 24.sp,
                            fontWeight = FontWeight.Bold,
                            fontFamily = FontFamily.Monospace,
                            textAlign = TextAlign.Center,
                            color = Color.White
                        ),
                        placeholder = {
                            Text(
                                if (isEmergencyMode) "12345678" else "••••",
                                fontSize = 24.sp,
                                fontFamily = FontFamily.Monospace,
                                textAlign = TextAlign.Center,
                                color = Color(0xFF475569)
                            )
                        },
                        colors = OutlinedTextFieldDefaults.colors(
                            focusedBorderColor = Color(0xFF6366F1),
                            unfocusedBorderColor = Color(0xFF334155),
                            focusedContainerColor = Color(0xFF0F172A),
                            unfocusedContainerColor = Color(0xFF0F172A)
                        ),
                        shape = RoundedCornerShape(12.dp),
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(bottom = 12.dp)
                    )

                    if (!errorMessage.isNullOrBlank()) {
                        Text(
                            text = errorMessage,
                            color = Color(0xFFF87171),
                            fontSize = 12.sp,
                            textAlign = TextAlign.Center,
                            modifier = Modifier.padding(bottom = 12.dp)
                        )
                    }

                    // Keypad / Action Button
                    Button(
                        onClick = {
                            if (isEmergencyMode) {
                                onVerifyRecoveryCode(pinText)
                            } else {
                                onVerifyPin(pinText)
                            }
                        },
                        enabled = pinText.length >= 4,
                        shape = RoundedCornerShape(10.dp),
                        colors = ButtonDefaults.buttonColors(
                            containerColor = if (isEmergencyMode) Color(0xFFD97706) else Color(0xFF6366F1)
                        ),
                        modifier = Modifier
                            .fillMaxWidth()
                            .height(48.dp)
                    ) {
                        Text(
                            text = if (isEmergencyMode) "Unlock with Recovery Code" else "Unlock Screen",
                            fontWeight = FontWeight.SemiBold,
                            fontSize = 14.sp
                        )
                    }
                }

                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(top = 16.dp),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    TextButton(
                        onClick = {
                            isEmergencyMode = !isEmergencyMode
                            pinText = ""
                        }
                    ) {
                        Text(
                            text = if (isEmergencyMode) "Back to PIN" else "Emergency Recovery",
                            fontSize = 12.sp,
                            color = if (isEmergencyMode) Color(0xFF818CF8) else Color(0xFFFBBF24)
                        )
                    }

                    TextButton(onClick = onDismiss) {
                        Text(
                            text = "Cancel",
                            fontSize = 12.sp,
                            color = Color(0xFF94A3B8)
                        )
                    }
                }
            }
        }
    }
}
