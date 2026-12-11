import { Link, useNavigate } from "react-router-dom";
import { AuthLayout } from "../components/AuthLayout";
import { LoginForm } from "../components/LoginForm";
import { useAuth } from "../context/AuthContext";

export function OperatorLoginPage() {
  const { loginOperator } = useAuth();
  const navigate = useNavigate();

  return (
    <AuthLayout variant="operator">
      <LoginForm
        title="Operator sign in"
        sub="Verify devices, run intervals and pay owners."
        rejectedMessage="That email and password don't match an active operator account."
        onLogin={async (email, password) => {
          await loginOperator(email, password);
          navigate("/operator");
        }}
        footer={
          <p>
            Owner?{" "}
            <Link to="/login/owner" className="font-medium text-link hover:underline">
              Sign in here
            </Link>
          </p>
        }
      />
    </AuthLayout>
  );
}
