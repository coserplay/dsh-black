import 'dart:io';
import 'package:flutter/material.dart';

void main() => runApp(const DshBlackApp());

class DshBlackApp extends StatelessWidget {
  const DshBlackApp({super.key});

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: 'DSH Black',
      debugShowCheckedModeBanner: false,
      theme: ThemeData(
        colorScheme: ColorScheme.fromSeed(
          seedColor: const Color(0xFF0B0F14),
          brightness: Brightness.dark,
        ),
        useMaterial3: true,
      ),
      home: const HomePage(),
    );
  }
}

class HomePage extends StatefulWidget {
  const HomePage({super.key});

  @override
  State<HomePage> createState() => _HomePageState();
}

class _HomePageState extends State<HomePage> {
  int _taps = 0;

  @override
  Widget build(BuildContext context) {
    final abi = Platform.version.split(' ').first;
    return Scaffold(
      appBar: AppBar(title: const Text('DSH Black')),
      body: Center(
        child: Column(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            const Icon(Icons.terminal, size: 64),
            const SizedBox(height: 16),
            const Text('pipeline alive', style: TextStyle(fontSize: 24)),
            const SizedBox(height: 8),
            Text('android ${Platform.operatingSystemVersion}',
                style: const TextStyle(fontSize: 12)),
            Text('dart $abi', style: const TextStyle(fontSize: 12)),
            const SizedBox(height: 24),
            FilledButton(
              onPressed: () => setState(() => _taps++),
              child: Text('tap: $_taps'),
            ),
          ],
        ),
      ),
    );
  }
}
