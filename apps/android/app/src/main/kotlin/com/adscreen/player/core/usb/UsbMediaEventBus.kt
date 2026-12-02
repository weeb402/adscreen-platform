package com.adscreen.player.core.usb

import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.asSharedFlow

/**
 * Process-local bus for USB mount/unmount events. Receivers and PlayerActivity
 * run in the same process; the replay=1 buffer ensures a mount that happened
 * just before Activity bind is still observed.
 */
object UsbMediaEventBus {
    private val _events = MutableSharedFlow<UsbMediaEvent>(replay = 1, extraBufferCapacity = 8)
    val events = _events.asSharedFlow()

    fun emit(event: UsbMediaEvent) {
        _events.tryEmit(event)
    }
}

sealed class UsbMediaEvent {
    data class Mounted(val path: String?) : UsbMediaEvent()
    data class Unmounted(val path: String?) : UsbMediaEvent()
}
