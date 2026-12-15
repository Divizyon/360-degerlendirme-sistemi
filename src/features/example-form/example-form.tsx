"use client";

import { useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";

import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";

import { exampleFormSchema, type ExampleFormValues } from "./schemas";

export function ExampleForm() {
  const [submitted, setSubmitted] = useState<ExampleFormValues | null>(null);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ExampleFormValues>({
    resolver: zodResolver(exampleFormSchema),
    defaultValues: { fullName: "", email: "" },
  });

  function onSubmit(values: ExampleFormValues) {
    setSubmitted(values);
  }

  return (
    <Card className="w-full max-w-md">
      <CardHeader>
        <CardTitle as="h1">Örnek form</CardTitle>
        <CardDescription>
          Alanları boş ya da hatalı bırakıp göndererek doğrulamayı deneyin.
        </CardDescription>
      </CardHeader>
      <form noValidate onSubmit={handleSubmit(onSubmit)}>
        <CardContent className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <label htmlFor="fullName" className="text-sm font-medium">
              Ad soyad
            </label>
            <Input
              id="fullName"
              autoComplete="name"
              aria-invalid={errors.fullName ? true : undefined}
              aria-describedby={errors.fullName ? "fullName-error" : undefined}
              {...register("fullName")}
            />
            {errors.fullName && (
              <p id="fullName-error" className="text-sm text-destructive">
                {errors.fullName.message}
              </p>
            )}
          </div>
          <div className="flex flex-col gap-1.5">
            <label htmlFor="email" className="text-sm font-medium">
              E-posta
            </label>
            <Input
              id="email"
              type="email"
              autoComplete="email"
              aria-invalid={errors.email ? true : undefined}
              aria-describedby={errors.email ? "email-error" : undefined}
              {...register("email")}
            />
            {errors.email && (
              <p id="email-error" className="text-sm text-destructive">
                {errors.email.message}
              </p>
            )}
          </div>
        </CardContent>
        <CardFooter className="mt-4 flex flex-col items-start gap-3">
          <Button type="submit" disabled={isSubmitting}>
            Gönder
          </Button>
          {submitted && (
            <p role="status" className="text-sm text-muted-foreground">
              Form geçerli: {submitted.fullName} ({submitted.email})
            </p>
          )}
        </CardFooter>
      </form>
    </Card>
  );
}
